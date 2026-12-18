import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { POST } from '@/app/api/ai/generate-character-image/route'

const { mocks, character } = vi.hoisted(() => ({
  mocks: {
    requireAuth: vi.fn(),
    generateImage: vi.fn(),
    chat: vi.fn(),
    saveMediaFile: vi.fn(),
    characterFindUnique: vi.fn(),
    characterUpdate: vi.fn(),
    appearanceFindFirst: vi.fn(),
    appearanceCreate: vi.fn(),
    appearanceUpdate: vi.fn(),
  },
  character: {
    id: 'character-1', dramaId: 'drama-1', name: 'Lin', gender: 'female',
    appearance: 'short black hair', personality: 'calm', role: 'lead',
  },
}))

vi.mock('@/lib/auth-helpers', () => ({ requireAuth: mocks.requireAuth }))
vi.mock('@/lib/ai-config', () => ({
  aiClient: { generateImage: mocks.generateImage, chat: mocks.chat },
  userIdContext: { run: (_userId: string, callback: () => unknown) => callback() },
  generationContext: { enterWith: vi.fn() },
}))
vi.mock('@/lib/db', () => ({
  db: {
    character: { findUnique: mocks.characterFindUnique, update: mocks.characterUpdate },
    characterAppearance: { findFirst: mocks.appearanceFindFirst, create: mocks.appearanceCreate, update: mocks.appearanceUpdate },
  },
}))
vi.mock('@/lib/file-storage', () => ({ saveMediaFile: mocks.saveMediaFile }))

function makeRequest() {
  return new NextRequest('http://localhost/api/ai/generate-character-image', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ characterId: 'character-1', referenceImages: ['data:image/png;base64,ref'] }),
  })
}

describe('generate-character-image route', () => {
  beforeEach(() => {
    mocks.requireAuth.mockResolvedValue({ userId: 'user-1' })
    mocks.characterFindUnique.mockResolvedValue(character)
    mocks.characterUpdate.mockResolvedValue({ ...character, imageUrl: '/api/files/generated.png' })
    mocks.appearanceFindFirst.mockResolvedValue(null)
    mocks.appearanceCreate.mockResolvedValue({
      id: 'appearance-1', characterId: 'character-1', imageUrl: '/api/files/generated.png',
      imageUrls: JSON.stringify(['/api/files/generated.png']),
    })
    mocks.saveMediaFile.mockResolvedValue({ url: '/api/files/generated.png' })
    mocks.chat.mockResolvedValue('短发，黑发')
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  it('returns the upstream error text instead of a generic message', async () => {
    mocks.generateImage.mockRejectedValue(new Error('供应商额度不足 (HTTP 403)：quota exceeded'))

    const response = await POST(makeRequest())

    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({ error: '供应商额度不足 (HTTP 403)：quota exceeded' })
  })

  it('saves parsed b64_json content and returns its stored URL', async () => {
    mocks.generateImage.mockResolvedValue('mock-b64-payload')

    const response = await POST(makeRequest())

    expect(response.status).toBe(200)
    expect(mocks.saveMediaFile).toHaveBeenCalledWith('mock-b64-payload', expect.objectContaining({
      mimeType: 'image/png', category: 'characters', dramaId: 'drama-1',
    }))
    expect((await response.json()).imageUrl).toBe('/api/files/generated.png')
  })
})
