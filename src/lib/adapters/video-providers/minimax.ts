import type { ProviderRequest, VideoProviderAdapter } from '../types'
import { joinProviderUrl } from '../url'


export class MiniMaxVideoAdapter implements VideoProviderAdapter {
  buildGenerateRequest(
    config: { baseUrl: string; apiKey: string; model: string },
    params: { prompt: string; firstFrameUrl?: string; lastFrameUrl?: string; duration?: number }
  ): ProviderRequest {
    const model = config.model || 'MiniMax-Video-01'
    const duration = params.duration || 5

    const content: Array<Record<string, unknown>> = [
      {
        type: 'text',
        text: `${params.prompt} --ratio 16:9 --dur ${duration}`,
      },
    ]

    if (params.firstFrameUrl) {
      content.push({
        type: 'image_url',
        image_url: { url: params.firstFrameUrl },
        role: 'first_frame',
      })
    }

    if (params.lastFrameUrl) {
      content.push({
        type: 'image_url',
        image_url: { url: params.lastFrameUrl },
        role: 'last_frame',
      })
    }

    return {
      url: joinProviderUrl(config.baseUrl, '/v1', '/video_generation'),
      method: 'POST',
      headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
      body: { model, content },
    }
  }

  parseGenerateResponse(result: unknown): {
    isAsync: boolean
    taskId?: string
    videoUrl?: string
  } {
    const resp = result as Record<string, unknown>
    const taskId = (resp.task_id as string) || (resp.id as string)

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
      url: joinProviderUrl(config.baseUrl, '/v1', `/video_generation/task/${taskId}`),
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

    if (status === 'completed' || status === 'succeeded') {
      const videoUrl = resp.video_url as string | undefined
      if (!videoUrl) {
        return { status: 'failed', error: 'MiniMax: Task completed but no video_url returned' }
      }
      return { status: 'completed', videoUrl }
    }

    if (status === 'failed') {
      return {
        status: 'failed',
        error: `MiniMax: Task failed - ${JSON.stringify(resp.error || resp)}`,
      }
    }

    // Running / Processing
    if (status === 'running' || status === 'processing') {
      return { status: 'processing' }
    }

    return { status: 'pending' }
  }
}

// ============================================================================
// VolcEngine Video Adapter (火山引擎/Seedance)
// ============================================================================
