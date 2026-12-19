import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { POST } from '@/app/api/ai/generate-image/route'

const { mocks } = vi.hoisted(() => ({
  mocks: {
    requireAuth: vi.fn(),
    generateImage: vi.fn(),
    getGenerationProvider: vi.fn(),
    saveMediaFile: vi.fn(),
    storyboardFindUnique: vi.fn(),
    storyboardUpdate: vi.fn(),
    dramaFindUnique: vi.fn(),
    characterFindMany: vi.fn(),
    sceneFindMany: vi.fn(),
    propFindMany: vi.fn(),
    episodeFindUnique: vi.fn(),
  },
}))

vi.mock('@/lib/auth-helpers', () => ({ requireAuth: mocks.requireAuth }))
vi.mock('@/lib/ai-config', () => ({
  aiClient: { generateImage: mocks.generateImage },
  userIdContext: { run: (_userId: string, callback: () => unknown) => callback() },
  generationContext: { enterWith: vi.fn() },
  getGenerationProvider: mocks.getGenerationProvider,
}))
vi.mock('@/lib/db', () => ({
  db: {
    storyboard: { findUnique: mocks.storyboardFindUnique, update: mocks.storyboardUpdate },
    drama: { findUnique: mocks.dramaFindUnique },
    character: { findMany: mocks.characterFindMany },
    scene: { findMany: mocks.sceneFindMany },
    prop: { findMany: mocks.propFindMany },
    episode: { findUnique: mocks.episodeFindUnique },
    imageGeneration: { create: vi.fn() },
  },
}))
vi.mock('@/lib/file-storage', () => ({ saveMediaFile: mocks.saveMediaFile }))
vi.mock('@/lib/cost-tracker', () => ({
  recordGenerationCost: vi.fn(),
  calcImageCredits: () => 1,
}))

function makeRequest(body: Record<string, unknown>) {
  return new NextRequest('http://localhost/api/ai/generate-image', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('generate-image storyboard cited asset consumption', () => {
  beforeEach(() => {
    mocks.requireAuth.mockResolvedValue({ userId: 'user-1' })
    mocks.getGenerationProvider.mockResolvedValue({ provider: 'mock', model: 'mock-img' })
    mocks.generateImage.mockResolvedValue('mock-b64')
    mocks.saveMediaFile.mockResolvedValue({ url: '/api/files/shot.png' })
    mocks.dramaFindUnique.mockResolvedValue({ styleTemplate: '' })
    mocks.storyboardUpdate.mockResolvedValue({})
    mocks.characterFindMany.mockResolvedValue([{
      id: 'c1', name: '阿珍', styleLock: false, lockedReferenceImage: null,
      sheetImageUrl: '/api/files/zhen-sheet.png', imageUrl: null, appearance: '旧描述',
      bibleVersion: 3, visualFingerprint: '{}',
      bible: JSON.stringify({ face: '圆脸柳眉', hair: '黑色齐肩发', wardrobe: '墨绿旗袍', anchorWords: ['银框眼镜', '墨绿旗袍', '左眉小痣'] }),
      appearances: [],
    }])
    mocks.sceneFindMany.mockResolvedValue([{
      id: 's1', location: '老茶馆', styleLock: false, lockedReferenceImage: null,
      imageUrl: '/api/files/teahouse.png', description: '旧场景', bibleVersion: 2,
      bible: JSON.stringify({ space: '临街木楼茶馆', setDressing: '八仙桌长条凳', timeLight: '午后斜光' }),
      images: [],
    }])
    mocks.propFindMany.mockResolvedValue([{
      id: 'p1', name: '玉佩', styleLock: true, lockedReferenceImage: '/api/files/jade-locked.png',
      sheetImageUrl: '/api/files/jade-sheet.png', imageUrl: null, description: '旧道具', bibleVersion: 4,
      bible: JSON.stringify({ type: '羊脂玉佩', materials: '和田玉', signatureDetails: '双鱼纹红绳' }),
    }])
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  it('cited shot: only cited anchors as reference input, bible text injected, assetRefs incl. prop', async () => {
    mocks.storyboardFindUnique.mockResolvedValue({
      characterIds: '["c1"]', sceneId: 's1', propIds: '["p1"]',
      episode: { dramaId: 'd1' },
    })

    const response = await POST(makeRequest({
      prompt: '阿珍在茶馆把玩玉佩', storyboardId: 'sb1', episodeId: 'e1',
    }))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(mocks.generateImage).toHaveBeenCalledTimes(1) // 仍只生成 1 张
    const [prompt, , options] = mocks.generateImage.mock.calls[0]
    expect(options.referenceImages).toEqual([
      '/api/files/zhen-sheet.png',
      '/api/files/teahouse.png',
      '/api/files/jade-locked.png', // 锁定参考图优先于设定图
    ])
    expect(prompt).toContain('银框眼镜') // 角色圣经锚点
    expect(prompt).toContain('双鱼纹红绳') // 道具圣经锚点
    expect(prompt).toContain('八仙桌长条凳') // 场景圣经锚点
    expect(body.citedAssetCount).toBe(3)
    expect(mocks.storyboardUpdate).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'sb1' },
      data: { assetRefs: JSON.stringify({ c1: 3, s1: 2, p1: 4 }) },
    }))
    // 引用清单权威：按 id 精确查，不走全剧角色收集
    expect(mocks.characterFindMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { dramaId: 'd1', id: { in: ['c1'] } },
    }))
    expect(mocks.episodeFindUnique).not.toHaveBeenCalled()
  })

  it('uncited shot: keeps legacy episode/dialogue collection behavior', async () => {
    mocks.storyboardFindUnique.mockResolvedValue({
      characterIds: '[]', sceneId: null, propIds: '[]',
      episode: { dramaId: 'd1' },
    })
    mocks.episodeFindUnique.mockResolvedValue({ dramaId: 'd1' })

    const response = await POST(makeRequest({
      prompt: '空镜', storyboardId: 'sb2', episodeId: 'e1', dialogueChar: '阿珍',
    }))

    expect(response.status).toBe(200)
    expect(mocks.episodeFindUnique).toHaveBeenCalled() // 原 collectStoryboardReferences 路径
    expect(mocks.propFindMany).not.toHaveBeenCalled()
  })
})
