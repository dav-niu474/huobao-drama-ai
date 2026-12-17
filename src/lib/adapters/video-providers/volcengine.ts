import type { ProviderRequest, VideoProviderAdapter } from '../types'
import { joinProviderUrl } from '../url'


export class VolcEngineVideoAdapter implements VideoProviderAdapter {
  buildGenerateRequest(
    config: { baseUrl: string; apiKey: string; model: string },
    params: { prompt: string; firstFrameUrl?: string; lastFrameUrl?: string; duration?: number }
  ): ProviderRequest {
    const model = config.model || 'doubao-seedance-1-5-pro-251215'
    const duration = Math.max(4, Math.min(12, params.duration || 5))

    const content: Array<Record<string, unknown>> = [
      { type: 'text', text: params.prompt },
    ]

    if (params.firstFrameUrl) {
      content.push({
        type: 'image_url',
        image_url: { url: params.firstFrameUrl },
      })
    }

    return {
      url: joinProviderUrl(config.baseUrl, '/api/v3', '/contents/generations/tasks'),
      method: 'POST',
      headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
      body: {
        model,
        content,
        generate_audio: false,
        ratio: '16:9',
        duration,
        watermark: false,
      },
    }
  }

  parseGenerateResponse(result: unknown): {
    isAsync: boolean
    taskId?: string
    videoUrl?: string
  } {
    const resp = result as Record<string, unknown>
    const taskId = resp.id as string | undefined

    if (!taskId) {
      throw new Error(`Video generation failed: API returned no task_id. Response: ${JSON.stringify(result).slice(0, 500)}`)
    }

    return { isAsync: true, taskId }
  }

  buildPollRequest(
    config: { baseUrl: string; apiKey: string; model: string },
    taskId: string
  ): ProviderRequest | null {
    return {
      url: joinProviderUrl(config.baseUrl, '/api/v3', `/contents/generations/tasks/${taskId}`),
      method: 'GET',
      headers: { Authorization: `Bearer ${config.apiKey}` },
      body: null,
    }
  }

  parsePollResponse(result: unknown): {
    status: 'pending' | 'processing' | 'completed' | 'failed'
    videoUrl?: string
    error?: string
  } {
    const resp = result as Record<string, unknown>
    const status = resp.status as string

    if (status === 'succeeded') {
      // video_url can be at top level or nested in content
      const videoUrl =
        (resp.video_url as string | undefined) ||
        ((resp.content as Record<string, unknown>)?.video_url as string | undefined)

      if (!videoUrl) {
        return {
          status: 'failed',
          error: 'VolcEngine: Task succeeded but no video_url returned',
        }
      }

      return { status: 'completed', videoUrl }
    }

    if (status === 'failed') {
      return {
        status: 'failed',
        error: `VolcEngine: Task failed - ${JSON.stringify(resp.error || resp)}`,
      }
    }

    if (status === 'running' || status === 'processing') {
      return { status: 'processing' }
    }

    return { status: 'pending' }
  }
}

// ============================================================================
// Vidu Video Adapter (Polling via GET /ent/v2/img2video/{task_id})
// ============================================================================
