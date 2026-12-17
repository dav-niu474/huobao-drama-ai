import type { ProviderRequest, VideoProviderAdapter } from '../types'
import { joinProviderUrl } from '../url'


export class AliVideoAdapter implements VideoProviderAdapter {
  /** Resolve ratio to Ali resolution string */
  private resolveResolution(ratio?: string): string {
    if (ratio === '16:9') return '1080P'
    return '720P' // covers 9:16, 1:1, and default
  }

  buildGenerateRequest(
    config: { baseUrl: string; apiKey: string; model: string },
    params: { prompt: string; firstFrameUrl?: string; lastFrameUrl?: string; duration?: number }
  ): ProviderRequest {
    const model = config.model || 'wan2.6-i2v-flash'
    const baseUrl = config.baseUrl || 'https://dashscope.aliyuncs.com'
    const duration = params.duration || 5
    const resolution = this.resolveResolution('16:9')

    const input: Record<string, unknown> = {
      prompt: params.prompt,
    }

    if (params.firstFrameUrl) {
      input.img_url = params.firstFrameUrl
    }

    if (params.lastFrameUrl) {
      input.last_img_url = params.lastFrameUrl
    }

    return {
      url: joinProviderUrl(baseUrl, '/api/v1', '/services/aigc/video-generation/video-synthesis'),
      method: 'POST',
      headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
      body: {
        model,
        input,
        parameters: {
          resolution,
          duration,
          watermark: false,
        },
      },
    }
  }

  parseGenerateResponse(result: unknown): {
    isAsync: boolean
    taskId?: string
    videoUrl?: string
  } {
    const resp = result as Record<string, unknown>
    const output = resp.output as Record<string, unknown> | undefined
    const taskId = output?.task_id as string | undefined

    if (!taskId) {
      throw new Error(`Video generation failed: API returned no task_id. Response: ${JSON.stringify(result).slice(0, 500)}`)
    }

    return { isAsync: true, taskId }
  }

  buildPollRequest(
    config: { baseUrl: string; apiKey: string; model: string },
    taskId: string
  ): ProviderRequest | null {
    const baseUrl = config.baseUrl || 'https://dashscope.aliyuncs.com'

    return {
      url: joinProviderUrl(baseUrl, '/api/v1', `/tasks/${taskId}`),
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
    const output = resp.output as Record<string, unknown> | undefined

    if (!output) {
      return { status: 'pending' }
    }

    const taskStatus = output.task_status as string

    if (taskStatus === 'SUCCEEDED') {
      const videoUrl = output.video_url as string | undefined
      if (!videoUrl) {
        return { status: 'failed', error: 'Ali: Task succeeded but no video_url returned' }
      }
      return { status: 'completed', videoUrl }
    }

    if (taskStatus === 'FAILED') {
      return {
        status: 'failed',
        error: `Ali: Task failed - ${JSON.stringify(output.message || output)}`,
      }
    }

    // RUNNING
    if (taskStatus === 'RUNNING') {
      return { status: 'processing' }
    }

    // PENDING, SUBMITTED, etc.
    return { status: 'pending' }
  }
}

// ============================================================================
// SCnet Seedance Video Adapter (国家超算互联网 Seedance)
// Doc: https://www.scnet.cn/ac/openapi/doc/2.0/moduleapi/api/video/seedance.html
// ============================================================================
