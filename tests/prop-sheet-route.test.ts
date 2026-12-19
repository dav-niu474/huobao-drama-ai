import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { POST } from '@/app/api/ai/generate-prop-sheet/route'

const fullBible = {
  type: '民国黄铜怀表',
  materials: '黄铜表壳，玻璃表蒙，牛皮表链',
  scale: '掌心大小，直径约五厘米',
  palette: '做旧黄铜金配深棕',
  eraWear: '边缘氧化发暗，表链有使用痕迹',
  signatureDetails: '表盖刻有梅花纹，指针停在三点零七分',
  taboos: '不得出现现代电子屏幕',
}

const { mocks, prop } = vi.hoisted(() => ({
  mocks: {
    requireAuth: vi.fn(),
    generateImage: vi.fn(),
    saveMediaFile: vi.fn(),
    propFindUnique: vi.fn(),
    propUpdate: vi.fn(),
    dramaFindUnique: vi.fn(),
  },
  prop: {
    id: 'prop-1', dramaId: 'drama-1', name: '古董怀表', category: '信物',
    description: '黄铜怀表，表盖刻梅花纹',
    imagePrompt: null, imageUrl: null,
    bible: '{}', bibleVersion: 0, sheetImageUrl: null,
    lockedReferenceImage: '/api/files/locked-prop.png', styleLock: true,
  },
}))

vi.mock('@/lib/auth-helpers', () => ({ requireAuth: mocks.requireAuth }))
vi.mock('@/lib/ai-config', () => ({
  aiClient: { generateImage: mocks.generateImage },
  userIdContext: { run: (_userId: string, callback: () => unknown) => callback() },
  generationContext: { enterWith: vi.fn() },
}))
vi.mock('@/lib/db', () => ({
  db: {
    prop: { findUnique: mocks.propFindUnique, update: mocks.propUpdate },
    drama: { findUnique: mocks.dramaFindUnique },
  },
}))
vi.mock('@/lib/file-storage', () => ({ saveMediaFile: mocks.saveMediaFile }))

function makeRequest(body: Record<string, unknown> = {}) {
  return new NextRequest('http://localhost/api/ai/generate-prop-sheet', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ propId: 'prop-1', ...body }),
  })
}

describe('generate-prop-sheet route', () => {
  beforeEach(() => {
    mocks.requireAuth.mockResolvedValue({ userId: 'user-1' })
    mocks.propFindUnique.mockResolvedValue({ ...prop, bible: JSON.stringify(fullBible), bibleVersion: 2 })
    mocks.propUpdate.mockImplementation(async ({ data }: any) => ({ ...prop, ...data }))
    mocks.dramaFindUnique.mockResolvedValue({ style: 'cinematic', styleTemplate: null, artStyle: null, colorScript: '{}' })
    mocks.saveMediaFile.mockResolvedValue({ url: '/api/files/prop-sheet.png' })
    mocks.generateImage.mockResolvedValue('mock-b64-payload')
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  it('quality gate: non-empty bible below standard returns 400 with fix and zero upstream calls', async () => {
    mocks.propFindUnique.mockResolvedValue({
      ...prop, bible: JSON.stringify({ type: '怀表' }), bibleVersion: 1,
    })

    const response = await POST(makeRequest())
    const body = await response.json()

    expect(response.status).toBe(400)
    expect(body.fix).toContain('一键补全圣经')
    expect(body.bibleAssessment.ready).toBe(false)
    expect(mocks.generateImage).not.toHaveBeenCalled()
    expect(mocks.saveMediaFile).not.toHaveBeenCalled()
  })

  it('legacy empty bible with short description is blocked before upstream', async () => {
    mocks.propFindUnique.mockResolvedValue({ ...prop, description: '怀表', bible: '{}' })

    const response = await POST(makeRequest())

    expect(response.status).toBe(400)
    expect(mocks.generateImage).not.toHaveBeenCalled()
  })

  it('generates exactly one sheet by default, locked reference first in edits input, persists sheetImageUrl', async () => {
    const response = await POST(makeRequest({ referenceImages: ['data:image/png;base64,ref'] }))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(mocks.generateImage).toHaveBeenCalledTimes(1)
    expect(mocks.generateImage).toHaveBeenCalledWith(
      expect.stringContaining('white-background prop design sheet'),
      expect.stringContaining('不得出现现代电子屏幕'),
      expect.objectContaining({
        width: 1536, height: 1024,
        referenceImages: ['/api/files/locked-prop.png', 'data:image/png;base64,ref'],
      }),
    )
    expect(mocks.saveMediaFile).toHaveBeenCalledWith('mock-b64-payload', expect.objectContaining({
      mimeType: 'image/png', category: 'props', dramaId: 'drama-1',
    }))
    expect(mocks.propUpdate).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'prop-1' },
      data: expect.objectContaining({
        imageUrl: '/api/files/prop-sheet.png',
        sheetImageUrl: '/api/files/prop-sheet.png',
      }),
    }))
    expect(body.count).toBe(1)
    expect(body.sheetImageUrl).toBe('/api/files/prop-sheet.png')
    expect(body.bibleVersion).toBe(2)
  })

  it('passes upstream error text through instead of a generic message', async () => {
    mocks.generateImage.mockRejectedValue(new Error('供应商额度不足 (HTTP 403)：quota exceeded'))

    const response = await POST(makeRequest())

    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({ error: '供应商额度不足 (HTTP 403)：quota exceeded' })
  })

  it('unlocked reference image does not participate (cost notice parity)', async () => {
    mocks.propFindUnique.mockResolvedValue({
      ...prop, bible: JSON.stringify(fullBible), bibleVersion: 2, styleLock: false,
    })

    const response = await POST(makeRequest())

    expect(response.status).toBe(200)
    expect(mocks.generateImage).toHaveBeenCalledTimes(1)
    expect(mocks.generateImage.mock.calls[0][2].referenceImages).toBeUndefined()
  })
})
