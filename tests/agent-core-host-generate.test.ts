import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  dramaFindFirst: vi.fn(),
  episodeFindUnique: vi.fn(),
  getProvider: vi.fn(),
  imageAdapter: { buildGenerateRequest: vi.fn(), parseGenerateResponse: vi.fn() },
  videoAdapter: { buildGenerateRequest: vi.fn(), parseGenerateResponse: vi.fn() },
  ttsAdapter: { buildGenerateRequest: vi.fn(), parseResponse: vi.fn() },
}))

vi.mock('@/lib/db', () => ({ db: { drama: { findFirst: mocks.dramaFindFirst }, episode: { findUnique: mocks.episodeFindUnique } } }))
vi.mock('@/lib/ai-config', () => ({
  getActiveProviderForUser: mocks.getProvider,
  userIdContext: { run: (_id: string, fn: () => unknown) => fn() },
}))
vi.mock('@/lib/adapters/image', () => ({ getImageAdapter: () => mocks.imageAdapter }))
vi.mock('@/lib/adapters/video', () => ({ getVideoAdapter: () => mocks.videoAdapter }))
vi.mock('@/lib/adapters/tts', () => ({ getTTSAdapter: () => mocks.ttsAdapter }))

import { generateImageOutputSchema, generateTtsOutputSchema, generateVideoOutputSchema } from '../packages/agent-core/src/tools'
import { createHostToolHandlers } from '../src/lib/agent-core-host'

const provider = { provider: 'mock', baseUrl: 'https://mock.invalid', apiKey: 'secret', model: 'mock-model' }
const ok = () => new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } })

describe('agent-core generation handlers', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => ok()))
    mocks.dramaFindFirst.mockResolvedValue({ id: 'drama-1', userId: 'user-1', members: [] })
    mocks.episodeFindUnique.mockResolvedValue({ id: 'episode-1', dramaId: 'drama-1', drama: { id: 'drama-1', userId: 'user-1', members: [] } })
    mocks.getProvider.mockResolvedValue(provider)
    for (const adapter of [mocks.imageAdapter, mocks.videoAdapter]) {
      adapter.buildGenerateRequest.mockReturnValue({ url: 'https://mock.invalid/generate', method: 'POST', headers: {}, body: {} })
    }
    mocks.ttsAdapter.buildGenerateRequest.mockReturnValue({ url: 'https://mock.invalid/generate', method: 'POST', headers: {}, body: {} })
  })

  it('returns contract errors when providers are not configured', async () => {
    mocks.getProvider.mockResolvedValue(null)
    const handlers = createHostToolHandlers({ userId: 'user-1', dramaId: 'drama-1' })
    expect(generateImageOutputSchema.parse(await handlers.generate_image!({ prompt: '一只猫' } as any, {})).error).toContain('未配置')
    expect(generateVideoOutputSchema.parse(await handlers.generate_video!({ prompt: '猫走路' } as any, {})).error).toContain('未配置')
    expect(generateTtsOutputSchema.parse(await handlers.generate_tts!({ text: '你好' } as any, {})).error).toContain('未配置')
  })

  it('denies unauthorized scopes before reading provider config', async () => {
    mocks.dramaFindFirst.mockResolvedValue(null)
    const handlers = createHostToolHandlers({ userId: 'user-1', dramaId: 'drama-1' })
    const result = await handlers.generate_image!({ prompt: '一只猫' } as any, {})
    expect(generateImageOutputSchema.parse(result).error).toContain('无权限')
    expect(mocks.getProvider).not.toHaveBeenCalled()
  })

  it('returns validated task, image and audio results through adapters', async () => {
    const handlers = createHostToolHandlers({ userId: 'user-1', dramaId: 'drama-1' })
    mocks.imageAdapter.parseGenerateResponse.mockReturnValue({ isAsync: true, taskId: 'image-task' })
    mocks.videoAdapter.parseGenerateResponse.mockReturnValue({ isAsync: true, taskId: 'video-task' })
    mocks.ttsAdapter.parseResponse.mockReturnValue({ audioBase64: 'YXVkaW8=', format: 'mp3' })
    const image = await handlers.generate_image!({ prompt: '一只猫' } as any, {})
    const video = await handlers.generate_video!({ prompt: '猫走路' } as any, {})
    const tts = await handlers.generate_tts!({ text: '你好' } as any, {})
    expect(generateImageOutputSchema.parse(image)).toMatchObject({ taskId: 'image-task', status: 'processing' })
    expect(generateVideoOutputSchema.parse(video)).toMatchObject({ taskId: 'video-task', status: 'processing' })
    expect(generateTtsOutputSchema.parse(tts)).toMatchObject({ audioBase64: 'YXVkaW8=', format: 'mp3' })
  })
})
