import type { ProviderRequest, VideoProviderAdapter } from '../types'
import { joinProviderUrl } from '../url'


export class ViduVideoAdapter implements VideoProviderAdapter {
  buildGenerateRequest(
    config: { baseUrl: string; apiKey: string; model: string },
    params: { prompt: string; firstFrameUrl?: string; lastFrameUrl?: string; duration?: number }
  ): ProviderRequest {
    const model = config.model || 'viduq3-turbo'
    const duration = params.duration || 4

    const images: string[] = []
    if (params.firstFrameUrl) {
      images.push(params.firstFrameUrl)
    }
    if (params.lastFrameUrl) {
      images.push(params.lastFrameUrl)
    }

    const body: Record<string, unknown> = {
      model,
      images,
      prompt: params.prompt,
      resolution: '720p',
    }

    if (duration) {
      body.duration = duration
    }

    return {
      url: joinProviderUrl(config.baseUrl, '/ent/v2', '/img2video'),
      method: 'POST',
      // Vidu uses "Token" prefix, NOT "Bearer"
      headers: { Authorization: `Token ${config.apiKey}`, 'Content-Type': 'application/json' },
      body,
    }
  }

  parseGenerateResponse(result: unknown): {
    isAsync: boolean
    taskId?: string
    videoUrl?: string
  } {
    const resp = result as Record<string, unknown>
    const taskId = resp.task_id as string | undefined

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
      url: joinProviderUrl(config.baseUrl, '/ent/v2', `/img2video/${taskId}`),
      method: 'GET',
      headers: { Authorization: `Token ${config.apiKey}` },
      body: null,
    }
  }

  parsePollResponse(result: unknown): {
    status: 'pending' | 'processing' | 'completed' | 'failed'
    videoUrl?: string
    error?: string
  } {
    const resp = result as Record<string, unknown>
    const state = resp.state as string

    if (state === 'success' || state === 'completed') {
      const videoUrl = (resp.video_url || (resp as Record<string, unknown>).url) as string | undefined
      if (!videoUrl) {
        return { status: 'failed', error: 'Vidu: Task completed but no video_url returned' }
      }
      return { status: 'completed', videoUrl }
    }

    if (state === 'failed' || state === 'error') {
      return {
        status: 'failed',
        error: `Vidu: Task failed - ${JSON.stringify(resp.error || resp)}`,
      }
    }

    // processing, running, etc.
    return { status: 'processing' }
  }
}

// ============================================================================
// Ali Video Adapter (阿里/万相视频)
// ============================================================================
