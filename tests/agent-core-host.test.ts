import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockDb = vi.hoisted(() => ({
  drama: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
  },
  episode: { findUnique: vi.fn() },
  character: { findMany: vi.fn() },
  scene: { findMany: vi.fn() },
  actor: { findMany: vi.fn() },
  storyboard: { findUnique: vi.fn() },
}))

vi.mock('@/lib/db', () => ({ db: mockDb }))

import { createHostToolHandlers, runCrewAgent } from '../src/lib/agent-core-host'

describe('agent-core host tool handlers', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockDb.drama.findFirst.mockResolvedValue({ id: 'drama-1', userId: 'user-1', members: [] })
    mockDb.drama.findUnique.mockResolvedValue(null)
    mockDb.episode.findUnique.mockResolvedValue({
      id: 'episode-1', dramaId: 'drama-1', episodeNumber: 1, title: '第一集',
      rawContent: '原始剧本', scriptContent: '结构化剧本', scriptStatus: 'ready', status: 'draft',
      drama: { id: 'drama-1', userId: 'user-1', members: [] },
    })
    mockDb.character.findMany.mockResolvedValue([{
      id: 'character-1', name: '林默', role: 'protagonist', gender: 'male', age: '30',
      appearance: '黑发', personality: '冷静', voiceStyle: '低沉', imagePrompt: 'cinematic man', imageUrl: '/character.png',
    }])
    mockDb.scene.findMany.mockResolvedValue([{
      id: 'scene-1', location: '天台', timeOfDay: 'night', description: '城市夜景', prompt: 'rooftop at night', imageUrl: '/scene.png',
    }])
    mockDb.actor.findMany.mockResolvedValue([{
      id: 'actor-1', name: '演员一', gender: 'female', ageRange: '青年', height: '', bodyType: '',
      appearanceModel: '{}', performanceModel: '{}', voiceModel: '{}', referenceImages: '["/actor.png"]',
      styleLock: true, status: 'ready',
    }])
  })

  it('reads an authorized episode script', async () => {
    const handlers = createHostToolHandlers({ userId: 'user-1', dramaId: 'drama-1' })
    const result = await handlers.read_script!({ episodeId: 'episode-1' } as any, {})
    expect(result).toMatchObject({
      episodeId: 'episode-1',
      title: '第一集',
      content: '结构化剧本',
      scriptContent: '结构化剧本',
      metadata: { dramaId: 'drama-1' },
    })
  })

  it('queries characters, scenes and user actors as mapped assets', async () => {
    const handlers = createHostToolHandlers({ userId: 'user-1', dramaId: 'drama-1' })
    const result = await handlers.query_assets!({ type: 'all', limit: 20 } as any, {})
    expect(result.total).toBe(3)
    expect(result.assets.map((asset: any) => asset.type)).toEqual(['character', 'scene', 'actor'])
    expect(result.assets.find((asset: any) => asset.type === 'actor')).toMatchObject({ id: 'actor-1', thumbnailUrl: '/actor.png' })
  })

  it('prefers free registered providers and preserves unknown pricing as an assumption', async () => {
    const handlers = createHostToolHandlers({ userId: 'user-1' })
    const result = await handlers.estimate_cost!({
      operations: [{ type: 'text', quantity: 2 }, { type: 'video', quantity: 1, provider: 'kling' }],
      currency: 'USD',
    } as any, {})
    expect(result.items?.[0]).toMatchObject({ provider: 'agnes', model: 'agnes-2.5-flash', unitCostUsd: 0, costUsd: 0 })
    expect(result.items?.[1]).toMatchObject({ provider: 'kling', price: null })
    expect(result.assumptions?.length).toBe(1)
    expect(result.totalCostUsd).toBeUndefined()
  })

  it('reviews a shot with deterministic media, duration and dialogue rules', async () => {
    const handlers = createHostToolHandlers({ userId: 'user-1', dramaId: 'drama-1' })
    const result = await handlers.review_shot!({ shot: { imageUrl: '/shot.png', duration: 3, dialogue: '' } } as any, {})
    expect(result.status).toBe('revise')
    expect(result.score).toBe(65)
    expect(result.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ location: 'video' }),
      expect.objectContaining({ location: 'dialogue' }),
    ]))
  })

  it('rejects access to an unauthorized drama', async () => {
    mockDb.drama.findFirst.mockResolvedValue(null)
    mockDb.drama.findUnique.mockResolvedValue({ id: 'drama-1', userId: 'other-user', members: [] })
    const handlers = createHostToolHandlers({ userId: 'user-1', dramaId: 'drama-1' })
    await expect(handlers.query_assets!({ type: 'all' } as any, {})).rejects.toThrow('无权限')
  })

  it('yields a structured error when no API key is configured', async () => {
    const events = []
    for await (const event of runCrewAgent({ agentId: 'writer', prompt: '读取剧本', userId: 'user-1' })) events.push(event)
    expect(events).toEqual([expect.objectContaining({ type: 'error', agentId: 'writer' })])
    expect((events[0] as any).error).toContain('API Key')
  })
})
