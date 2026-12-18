import type { ImageProviderAdapter, ProviderRequest, ReferenceImageData } from '../types'
import { joinProviderUrl } from '../url'

export class AliImageAdapter implements ImageProviderAdapter {
  buildGenerateRequest(
    config: { baseUrl: string; apiKey: string; model: string },
    params: { prompt: string; size?: string; negativePrompt?: string; referenceImages?: string[] }
  ): ProviderRequest {
    const base = config.baseUrl || 'https://dashscope.aliyuncs.com'
    const url = joinProviderUrl(base, '/api/v1', '/services/aigc/image-generation/generation')

    const model = config.model || 'wan2.6-t2i'

    // Size mapping for Ali
    let aliSize: string
    if (params.size === '1920x1080') {
      aliSize = '1696*960'
    } else if (params.size === '1080x1920') {
      aliSize = '960*1696'
    } else {
      aliSize = '1280*1280'
    }

    // Build content parts — text prompt + optional reference image
    const contentParts: Array<Record<string, unknown>> = [{ text: params.prompt }]

    // Ali Wanxiang supports reference image via image field in content
    if (params.referenceImages?.length) {
      contentParts.push({
        image: params.referenceImages[0],
      })
    }

    const body = {
      model,
      input: {
        messages: [
          {
            role: 'user',
            content: contentParts,
          },
        ],
      },
      parameters: {
        size: aliSize,
        n: 1,
        negative_prompt: params.negativePrompt || '',
        prompt_extend: true,
        watermark: false,
      },
    }

    return {
      url,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
        'X-DashScope-Async': 'enable',
      },
      body,
    }
  }

  parseGenerateResponse(result: any): {
    isAsync: boolean
    taskId?: string
    imageUrl?: string
    imageBase64?: string
  } {
    // Ali always returns async with task_id in output
    const taskId = result?.output?.task_id
    const taskStatus = result?.output?.task_status

    if (taskId) {
      // If task already succeeded (unlikely but possible)
      if (taskStatus === 'SUCCEEDED') {
        const imageUrl = result?.output?.choices?.[0]?.message?.content?.[0]?.image
        return { isAsync: false, imageUrl }
      }
      return { isAsync: true, taskId }
    }

    // Check for sync response with data
    if (result?.data?.length) {
      const url = result.data[0]?.url
      return { isAsync: false, imageUrl: url }
    }

    return { isAsync: false }
  }

  buildPollRequest(
    config: { baseUrl: string; apiKey: string; model: string },
    taskId: string
  ): ProviderRequest | null {
    const base = config.baseUrl || 'https://dashscope.aliyuncs.com'
    return {
      url: joinProviderUrl(base, '/api/v1', `/tasks/${taskId}`),
      method: 'GET',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: null,
    }
  }

  parsePollResponse(result: any): {
    status: 'pending' | 'processing' | 'completed' | 'failed'
    imageUrl?: string
    imageBase64?: string
    error?: string
  } {
    const taskStatus = result?.output?.task_status

    if (taskStatus === 'SUCCEEDED') {
      const imageUrl = result?.output?.choices?.[0]?.message?.content?.[0]?.image
      return { status: 'completed', imageUrl }
    }
    if (taskStatus === 'FAILED') {
      const errMsg = result?.output?.message || result?.output?.error?.message || 'Image generation failed'
      return { status: 'failed', error: errMsg }
    }
    if (taskStatus === 'RUNNING' || taskStatus === 'PROCESSING') {
      return { status: 'processing' }
    }
    // PENDING, QUEUED, etc.
    return { status: 'pending' }
  }
}

// ============================================================
// Adapter Registry
// ============================================================
