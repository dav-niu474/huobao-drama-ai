import type { ImageProviderAdapter, ProviderRequest, ReferenceImageData } from '../types'
import { joinProviderUrl } from '../url'
import { sizeToAspectRatio } from '../utils/image'

export class GeminiImageAdapter implements ImageProviderAdapter {
  buildGenerateRequest(
    config: { baseUrl: string; apiKey: string; model: string },
    params: { prompt: string; size?: string; negativePrompt?: string; referenceImages?: string[]; referenceImagesData?: ReferenceImageData[] }
  ): ProviderRequest {
    const model = config.model || 'gemini-2.0-flash-exp-image-generation'
    const base = config.baseUrl.replace(/\/$/, '')

    // Gemini uses query param for auth
    const url = `${base}/v1beta/models/${model}:generateContent?key=${config.apiKey}`

    const aspectRatio = sizeToAspectRatio(params.size)

    // Build parts array — text prompt + optional reference images as inlineData
    const parts: Array<Record<string, unknown>> = [{ text: params.prompt }]

    // Gemini supports reference images via inlineData parts in the contents array
    if (params.referenceImagesData?.length) {
      for (const refData of params.referenceImagesData) {
        parts.push({
          inlineData: {
            mimeType: refData.mimeType,
            data: refData.base64,
          },
        })
      }
    }

    const body: Record<string, unknown> = {
      contents: [{ parts }],
      generationConfig: {
        responseModalities: ['IMAGE', 'TEXT'],
        imageConfig: {
          aspectRatio,
          imageSize: '2K',
        },
      },
    }

    return {
      url,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': config.apiKey,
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
    // Gemini is synchronous — no task_id polling
    // Response: candidates[0].content.parts[].inlineData.data (base64)
    const candidates = result?.candidates
    if (candidates?.length) {
      for (const candidate of candidates) {
        const parts = candidate?.content?.parts
        if (parts?.length) {
          for (const part of parts) {
            const inlineData = part?.inlineData
            if (inlineData?.data) {
              return { isAsync: false, imageBase64: inlineData.data }
            }
          }
        }
      }
    }
    return { isAsync: false }
  }

  buildPollRequest(
    _config: { baseUrl: string; apiKey: string; model: string },
    _taskId: string
  ): ProviderRequest | null {
    // Gemini is synchronous — no polling needed
    return null
  }

  parsePollResponse(_result: unknown): {
    status: 'pending' | 'processing' | 'completed' | 'failed'
    imageUrl?: string
    imageBase64?: string
    error?: string
  } {
    // Should never be called for Gemini
    return { status: 'failed', error: 'Gemini adapter does not support polling' }
  }
}

// ============================================================
// MiniMax Image Adapter
// ============================================================
