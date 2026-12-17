import type { ProviderRequest, VideoProviderAdapter } from '../types'
import { joinProviderUrl } from '../url'


export class AgnesVideoAdapter implements VideoProviderAdapter {
  buildGenerateRequest(
    config: { baseUrl: string; apiKey: string; model: string },
    params: { prompt: string; firstFrameUrl?: string; lastFrameUrl?: string; duration?: number }
  ): ProviderRequest {
    const publicUrl = (value?: string): value is string => /^https?:\/\//i.test(value || '')
    const firstFrame = publicUrl(params.firstFrameUrl) ? params.firstFrameUrl : undefined
    const lastFrame = publicUrl(params.lastFrameUrl) ? params.lastFrameUrl : undefined
    const body: Record<string, unknown> = {
      model: config.model, prompt: params.prompt, mode: firstFrame || lastFrame ? 'keyframe' : 'text',
      seconds: params.duration || 5, size: '720P', aspect_ratio: '16:9',
    }
    if (firstFrame) body.first_frame = firstFrame
    if (lastFrame) body.last_frame = lastFrame
    return { url: joinProviderUrl(config.baseUrl, '/v1', '/videos'), method: 'POST',
      headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' }, body }
  }

  parseGenerateResponse(result: unknown): { isAsync: boolean; taskId?: string; videoUrl?: string } {
    const resp = result as Record<string, unknown>
    const taskId = (resp.video_id as string) || (resp.id as string) || (resp.task_id as string)
    if (!taskId) throw new Error(`Video generation failed: API returned no task_id. Response: ${JSON.stringify(result).slice(0, 500)}`)
    return { isAsync: true, taskId }
  }

  buildPollRequest(config: { baseUrl: string; apiKey: string; model: string }, taskId: string): ProviderRequest {
    const baseUrl = config.baseUrl.replace(/\/v1\/?$/i, '')
    const query = new URLSearchParams({ video_id: taskId, model_name: config.model })
    return { url: `${joinProviderUrl(baseUrl, '', '/agnesapi')}?${query.toString()}`, method: 'GET',
      headers: { Authorization: `Bearer ${config.apiKey}` }, body: null }
  }

  parsePollResponse(result: unknown): { status: 'pending' | 'processing' | 'completed' | 'failed'; videoUrl?: string; error?: string } {
    const resp = result as Record<string, unknown>
    const status = String(resp.status || '').toLowerCase()
    if (status === 'completed' || status === 'succeeded') {
      const metadata = resp.metadata as Record<string, unknown> | undefined
      const video = resp.video as Record<string, unknown> | undefined
      const videoUrl = [resp.url, resp.video_url, metadata?.url, video?.url].find((value): value is string => typeof value === 'string' && value.length > 0)
      return videoUrl ? { status: 'completed', videoUrl } : { status: 'failed', error: 'Agnes: Task completed but no video URL returned' }
    }
    if (status === 'failed' || status === 'error') return { status: 'failed', error: `Agnes: Task failed - ${JSON.stringify(resp.error || resp)}` }
    if (status === 'processing' || status === 'running') return { status: 'processing' }
    return { status: 'pending' }
  }
}
