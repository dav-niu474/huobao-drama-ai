import type { ImageProviderAdapter, ProviderRequest, ReferenceImageData } from '../types'
import { joinProviderUrl } from '../url'
import { parseSize } from '../utils/image'

export class MiniMaxImageAdapter implements ImageProviderAdapter {
  buildGenerateRequest(
    config: { baseUrl: string; apiKey: string; model: string },
    params: { prompt: string; size?: string; negativePrompt?: string; referenceImages?: string[]; referenceImagesData?: ReferenceImageData[] }
  ): ProviderRequest {
    const url = joinProviderUrl(config.baseUrl, '/v1', '/image_generation')

    const model = config.model || 'MiniMax-Image-01'

    const { width, height } = parseSize(params.size)

    const body: Record<string, unknown> = {
      model,
      prompt: params.prompt,
      size: params.size || '1920x1080',
      n: 1,
      aspect_ratio: `${width}/${height}`,
    }

    // MiniMax supports reference images via the `image` field
    if (params.referenceImages?.length) {
      body.image = params.referenceImages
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
    // Async response — returns task_id
    if (result?.task_id) {
      return { isAsync: true, taskId: result.task_id }
    }

    // Sync response — data array with url
    if (result?.data?.length) {
      const url = result.data[0]?.url || result.data[0]?.image_url
      const b64 = result.data[0]?.b64_json
      if (b64) {
        return { isAsync: false, imageBase64: b64 }
      }
      return { isAsync: false, imageUrl: url }
    }

    // Also check top-level image_url
    if (result?.image_url) {
      return { isAsync: false, imageUrl: result.image_url }
    }

    return { isAsync: false }
  }

  buildPollRequest(
    config: { baseUrl: string; apiKey: string; model: string },
    taskId: string
  ): ProviderRequest | null {
    return {
      url: joinProviderUrl(config.baseUrl, '/v1', `/image_generation/task/${taskId}`),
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
      // MiniMax returns image_url at top level or nested in data
      const url = result?.image_url || result?.data?.image_url || result?.data?.url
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
// VolcEngine Image Adapter (火山引擎 / Seedream)
// ============================================================
