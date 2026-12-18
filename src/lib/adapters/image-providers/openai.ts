import type { ImageProviderAdapter, ProviderRequest, ReferenceImageData } from '../types'
import { joinProviderUrl } from '../url'

export class OpenAIImageAdapter implements ImageProviderAdapter {
  buildGenerateRequest(
    config: { baseUrl: string; apiKey: string; model: string },
    params: { prompt: string; size?: string; negativePrompt?: string; referenceImages?: string[]; referenceImagesData?: ReferenceImageData[] }
  ): ProviderRequest {
    const url = joinProviderUrl(config.baseUrl, '/v1', '/images/generations')

    const body: Record<string, unknown> = {
      model: config.model,
      prompt: params.prompt,
      size: params.size || '1024x1024',
      n: 1,
      response_format: 'url',
    }

    // OpenAI GPT-Image-1 supports reference images via the image field
    // Also works with Chatfire and other OpenAI-compatible providers
    if (params.referenceImages?.length) {
      body.image = params.referenceImages[0]
    }

    return {
      url,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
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
    // Sync response first — some providers (e.g. Agnes) return both
    // data[0].url and a task_id; the image is already done.
    if (result?.data?.length) {
      const url = result.data[0]?.url
      const b64 = result.data[0]?.b64_json
      if (b64) {
        return { isAsync: false, imageBase64: b64 }
      }
      if (url) {
        return { isAsync: false, imageUrl: url }
      }
    }

    // Async response — provider returns only a task_id
    if (result?.task_id) {
      return { isAsync: true, taskId: result.task_id }
    }

    return { isAsync: false }
  }

  buildPollRequest(
    config: { baseUrl: string; apiKey: string; model: string },
    taskId: string
  ): ProviderRequest | null {
    return {
      url: joinProviderUrl(config.baseUrl, '/v1', `/images/task/${taskId}`),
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
    const status = result?.status?.toLowerCase()
    if (status === 'completed' || status === 'succeeded') {
      const url = result?.data?.[0]?.url
      const b64 = result?.data?.[0]?.b64_json
      if (b64) {
        return { status: 'completed', imageBase64: b64 }
      }
      return { status: 'completed', imageUrl: url }
    }
    if (status === 'failed') {
      return { status: 'failed', error: result?.error?.message || result?.message || 'Image generation failed' }
    }
    // Still in progress
    if (status === 'processing') {
      return { status: 'processing' }
    }
    return { status: 'pending' }
  }
}

// ============================================================
// Gemini Image Adapter
// ============================================================
