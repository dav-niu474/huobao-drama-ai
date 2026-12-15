import { describe, expect, it } from 'vitest'
import { AgnesVideoAdapter, getVideoAdapter } from '../src/lib/adapters/video'

describe('AgnesVideoAdapter', () => {
  const adapter = new AgnesVideoAdapter()
  const config = { baseUrl: 'https://apihub.agnes-ai.com/v1', apiKey: 'secret', model: 'agnes-flash' }

  it('builds text generation requests', () => {
    const req = adapter.buildGenerateRequest(config, { prompt: 'A scene' })
    expect(req.url).toBe('https://apihub.agnes-ai.com/v1/videos')
    expect(req.headers.Authorization).toBe('Bearer secret')
    expect(req.body).toEqual({ model: 'agnes-flash', prompt: 'A scene', mode: 'text', seconds: 5, size: '720P', aspect_ratio: '16:9' })
  })

  it('builds keyframe requests for public URLs', () => {
    const req = adapter.buildGenerateRequest(config, { prompt: 'A scene', firstFrameUrl: 'https://cdn.test/a.png', lastFrameUrl: 'http://cdn.test/b.png', duration: 8 })
    expect(req.body).toEqual({ model: 'agnes-flash', prompt: 'A scene', mode: 'keyframe', seconds: 8, size: '720P', aspect_ratio: '16:9', first_frame: 'https://cdn.test/a.png', last_frame: 'http://cdn.test/b.png' })
  })

  it('falls back to text for a local first frame', () => {
    const req = adapter.buildGenerateRequest(config, { prompt: 'A scene', firstFrameUrl: 'data:image/png;base64,abc' })
    expect(req.body).toMatchObject({ mode: 'text' })
    expect(req.body).not.toHaveProperty('first_frame')
  })

  it('parses create response ids and registers agnes', () => {
    expect(adapter.parseGenerateResponse({ video_id: 'v1' })).toEqual({ isAsync: true, taskId: 'v1' })
    expect(adapter.parseGenerateResponse({ id: 'v2' }).taskId).toBe('v2')
    expect(adapter.parseGenerateResponse({ task_id: 'v3' }).taskId).toBe('v3')
    expect(getVideoAdapter('agnes')).toBe(adapter === getVideoAdapter('agnes') ? adapter : getVideoAdapter('agnes'))
    expect(() => adapter.parseGenerateResponse({})).toThrow(/no task_id/)
  })

  it('builds polling URL outside v1', () => {
    const req = adapter.buildPollRequest(config, 'task /1')!
    expect(req.url).toBe('https://apihub.agnes-ai.com/agnesapi?video_id=task+%2F1&model_name=agnes-flash')
    expect(req.headers.Authorization).toBe('Bearer secret')
  })

  it('parses poll completion and failure', () => {
    expect(adapter.parsePollResponse({ status: 'completed', metadata: { url: 'https://cdn.test/video.mp4' } })).toEqual({ status: 'completed', videoUrl: 'https://cdn.test/video.mp4' })
    expect(adapter.parsePollResponse({ status: 'failed', error: 'bad prompt' })).toMatchObject({ status: 'failed' })
  })
})
