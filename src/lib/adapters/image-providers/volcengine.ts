import type { ImageProviderAdapter, ProviderRequest, ReferenceImageData } from '../types'
import { joinProviderUrl } from '../url'
import { parseSize } from '../utils/image'

export class VolcEngineImageAdapter implements ImageProviderAdapter {
  buildGenerateRequest(
    config: { baseUrl: string; apiKey: string; model: string },
    params: { prompt: string; size?: string; negativePrompt?: string; referenceImages?: string[]; referenceImagesData?: ReferenceImageData[] }
  ): ProviderRequest {
    const url = joinProviderUrl(config.baseUrl, '/api/v3', '/images/generations')

    const model = config.model || 'doubao-seedream-5-0-lite'
    const { width, height } = parseSize(params.size)

    const body: Record<string, unknown> = {
      model,
      prompt: params.prompt,
      width,
      height,
    }

    // VolcEngine Seedream supports reference image via ref_img parameter
    if (params.referenceImages?.length) {
      body.ref_img = params.referenceImages[0]
      body.ref_img_weight = 0.5  // Balance between reference and prompt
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
    // Async — returns task_id
    if (result?.task_id) {
      return { isAsync: true, taskId: result.task_id }
    }

    // Sync — data array
    if (result?.data?.length) {
      const url = result.data[0]?.url
      const b64 = result.data[0]?.b64_json
      if (b64) {
        return { isAsync: false, imageBase64: b64 }
      }
      return { isAsync: false, imageUrl: url }
    }

    return { isAsync: false }
  }

  buildPollRequest(
    config: { baseUrl: string; apiKey: string; model: string },
    taskId: string
  ): ProviderRequest | null {
    return {
      url: joinProviderUrl(config.baseUrl, '/api/v3', `/images/generations/${taskId}`),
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
    if (status === 'succeeded' || status === 'completed') {
      const url = result?.data?.[0]?.url
      return { status: 'completed', imageUrl: url }
    }
    if (status === 'failed') {
      return { status: 'failed', error: result?.error?.message || result?.message || 'Image generation failed' }
    }
    if (status === 'processing') {
      return { status: 'processing' }
    }
    return { status: 'pending' }
  }
}

// ============================================================
// Ali Image Adapter (阿里 / 万相)
// ============================================================
