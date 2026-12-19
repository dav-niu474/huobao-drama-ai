import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import {
  batchReferenceLockNotice,
  isUsableReferenceImageUrl,
  lockedReferenceImageOf,
  mergeReferenceImages,
  referenceLockNotice,
} from '@/lib/reference-lock'
import { POST as uploadPost } from '@/app/api/upload/route'
import { DELETE as unlockCharacter, POST as lockCharacter } from '@/app/api/ai/lock-character-style/route'
import { DELETE as unlockScene } from '@/app/api/ai/lock-scene-style/route'
import { POST as generateSceneImage } from '@/app/api/ai/generate-scene-image/route'

const { mocks } = vi.hoisted(() => ({
  mocks: {
    requireAuth: vi.fn(),
    saveMediaFile: vi.fn(),
    generateImage: vi.fn(),
    characterFindUnique: vi.fn(),
    characterUpdate: vi.fn(),
    sceneFindUnique: vi.fn(),
    sceneUpdate: vi.fn(),
    propFindUnique: vi.fn(),
    propUpdate: vi.fn(),
    dramaFindUnique: vi.fn(),
    sceneImageCreate: vi.fn(),
    sceneImageCount: vi.fn(),
    sceneImageUpdate: vi.fn(),
  },
}))

vi.mock('@/lib/auth-helpers', () => ({ requireAuth: mocks.requireAuth }))
vi.mock('@/lib/file-storage', () => ({ saveMediaFile: mocks.saveMediaFile }))
vi.mock('@/lib/ai-config', () => ({
  aiClient: { generateImage: mocks.generateImage },
  userIdContext: { run: (_userId: string, callback: () => unknown) => callback() },
  generationContext: { enterWith: vi.fn() },
}))
vi.mock('@/lib/reference-collector', () => ({
  extractVisualFingerprint: vi.fn(async () => ({})),
}))
vi.mock('@/lib/db', () => ({
  db: {
    character: { findUnique: mocks.characterFindUnique, update: mocks.characterUpdate },
    scene: { findUnique: mocks.sceneFindUnique, update: mocks.sceneUpdate },
    prop: { findUnique: mocks.propFindUnique, update: mocks.propUpdate },
    drama: { findUnique: mocks.dramaFindUnique },
    sceneImage: { create: mocks.sceneImageCreate, count: mocks.sceneImageCount, update: mocks.sceneImageUpdate },
    storyboard: { findUnique: vi.fn(), update: vi.fn() },
  },
}))

function uploadRequest(fields: Record<string, string>, file = new File(['png-bytes'], 'ref.png', { type: 'image/png' })) {
  const form = new FormData()
  form.append('file', file)
  for (const [key, value] of Object.entries(fields)) form.append(key, value)
  return new NextRequest('http://localhost/api/upload', { method: 'POST', body: form })
}

function jsonRequest(url: string, method: string, body: unknown) {
  return new NextRequest(url, {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('reference-lock helpers', () => {
  it('only locked, usable stock forms count as reference input', () => {
    expect(lockedReferenceImageOf({ styleLock: true, lockedReferenceImage: '/api/files/db/abc.png' })).toBe('/api/files/db/abc.png')
    expect(lockedReferenceImageOf({ styleLock: true, lockedReferenceImage: 'https://blob.example/ref.png' })).toBe('https://blob.example/ref.png')
    expect(lockedReferenceImageOf({ styleLock: false, lockedReferenceImage: '/api/files/ref.png' })).toBeNull()
    expect(lockedReferenceImageOf({ styleLock: true, lockedReferenceImage: '  ' })).toBeNull()
    expect(lockedReferenceImageOf({ styleLock: true, lockedReferenceImage: null })).toBeNull()
    expect(lockedReferenceImageOf(null)).toBeNull()
    expect(isUsableReferenceImageUrl('/uploads/legacy.png')).toBe(false)
    expect(isUsableReferenceImageUrl('data:image/png;base64,abc')).toBe(true)
  })

  it('merges locked-first, dedupes and drops unusable forms', () => {
    expect(mergeReferenceImages('/api/files/locked.png', ['/api/files/locked.png', 'https://x/y.png', '', null, '/relative.png']))
      .toEqual(['/api/files/locked.png', 'https://x/y.png'])
  })

  it('cost notice states locked reference input without extra count, and unlocked non-participation', () => {
    expect(referenceLockNotice({ styleLock: true, lockedReferenceImage: '/api/files/ref.png' })).toContain('不额外增加张数')
    expect(referenceLockNotice({ styleLock: false, lockedReferenceImage: '/api/files/ref.png' })).toContain('不作生成输入')
    expect(referenceLockNotice({ styleLock: false, lockedReferenceImage: null })).toBeUndefined()
    expect(batchReferenceLockNotice([
      { styleLock: true, lockedReferenceImage: '/api/files/a.png' },
      { styleLock: false, lockedReferenceImage: '/api/files/b.png' },
    ])).toContain('其中 1 项')
  })
})

describe('upload route reference locking', () => {
  beforeEach(() => {
    mocks.requireAuth.mockResolvedValue({ userId: 'user-1' })
    mocks.saveMediaFile.mockResolvedValue({ url: '/api/files/db/uploaded.png' })
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => { vi.restoreAllMocks(); vi.clearAllMocks() })

  it('prop lockedReferenceImage upload locks the prop', async () => {
    mocks.propFindUnique.mockResolvedValue({ id: 'prop-1', dramaId: 'drama-1', drama: { userId: 'user-1' } })
    mocks.propUpdate.mockResolvedValue({ id: 'prop-1', lockedReferenceImage: '/api/files/db/uploaded.png', styleLock: true })

    const response = await uploadPost(uploadRequest({ propId: 'prop-1', fieldType: 'lockedReferenceImage' }))

    expect(response.status).toBe(200)
    expect(mocks.propUpdate).toHaveBeenCalledWith({
      where: { id: 'prop-1' },
      data: { lockedReferenceImage: '/api/files/db/uploaded.png', styleLock: true },
    })
    expect((await response.json()).prop.styleLock).toBe(true)
  })

  it('character/scene reference uploads lock, plain image upload does not', async () => {
    mocks.characterFindUnique.mockResolvedValue({ id: 'char-1', dramaId: 'drama-1', drama: { userId: null } })
    mocks.characterUpdate.mockResolvedValue({ id: 'char-1' })
    mocks.sceneFindUnique.mockResolvedValue({ id: 'scene-1', dramaId: 'drama-1', drama: { userId: 'user-1' } })
    mocks.sceneUpdate.mockResolvedValue({ id: 'scene-1' })

    expect((await uploadPost(uploadRequest({ characterId: 'char-1', fieldType: 'lockedReferenceImage' }))).status).toBe(200)
    expect(mocks.characterUpdate).toHaveBeenCalledWith(expect.objectContaining({
      data: { lockedReferenceImage: '/api/files/db/uploaded.png', styleLock: true },
    }))
    expect((await uploadPost(uploadRequest({ sceneId: 'scene-1', fieldType: 'imageUrl' }))).status).toBe(200)
    expect(mocks.sceneUpdate).toHaveBeenCalledWith(expect.objectContaining({
      data: { imageUrl: '/api/files/db/uploaded.png' },
    }))
  })

  it('rejects other users\u2019 assets, empty files and mismatched fieldType', async () => {
    mocks.propFindUnique.mockResolvedValue({ id: 'prop-1', dramaId: 'drama-1', drama: { userId: 'someone-else' } })
    expect((await uploadPost(uploadRequest({ propId: 'prop-1', fieldType: 'lockedReferenceImage' }))).status).toBe(403)
    expect(mocks.propUpdate).not.toHaveBeenCalled()

    const empty = new File([], 'ref.png', { type: 'image/png' })
    expect((await uploadPost(uploadRequest({ propId: 'prop-1', fieldType: 'lockedReferenceImage' }, empty))).status).toBe(400)
    expect((await uploadPost(uploadRequest({ propId: 'prop-1', fieldType: 'frontImageUrl' }))).status).toBe(400)
    expect((await uploadPost(uploadRequest({ propId: 'prop-1', sceneId: 'scene-1', fieldType: 'lockedReferenceImage' }))).status).toBe(400)
  })
})

describe('lock/unlock semantics', () => {
  beforeEach(() => {
    mocks.requireAuth.mockResolvedValue({ userId: 'user-1' })
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => { vi.restoreAllMocks(); vi.clearAllMocks() })

  it('unlock keeps the uploaded reference image for re-locking', async () => {
    mocks.characterUpdate.mockResolvedValue({ id: 'char-1', name: '林夏', styleLock: false, lockedReferenceImage: '/api/files/ref.png' })
    const response = await unlockCharacter(jsonRequest('http://localhost/api/ai/lock-character-style', 'DELETE', { characterId: 'char-1' }))
    expect(response.status).toBe(200)
    expect(mocks.characterUpdate).toHaveBeenCalledWith({ where: { id: 'char-1' }, data: { styleLock: false } })
    expect((await response.json()).character.lockedReferenceImage).toBe('/api/files/ref.png')

    mocks.sceneUpdate.mockResolvedValue({ id: 'scene-1', location: '车站', styleLock: false, lockedReferenceImage: '/api/files/scene-ref.png' })
    const sceneResponse = await unlockScene(jsonRequest('http://localhost/api/ai/lock-scene-style', 'DELETE', { sceneId: 'scene-1' }))
    expect(mocks.sceneUpdate).toHaveBeenCalledWith({ where: { id: 'scene-1' }, data: { styleLock: false } })
    expect((await sceneResponse.json()).scene.lockedReferenceImage).toBe('/api/files/scene-ref.png')
  })

  it('re-locking does not overwrite the uploaded reference with the main image', async () => {
    mocks.characterFindUnique.mockResolvedValue({
      id: 'char-1', name: '林夏', appearance: '短黑发', imageUrl: '/api/files/main.png',
      lockedReferenceImage: '/api/files/uploaded-ref.png', visualFingerprint: '{}',
      appearances: [{ imageUrl: '/api/files/appearance.png', description: '短黑发' }],
    })
    mocks.characterUpdate.mockImplementation(async ({ data }: any) => ({
      id: 'char-1', name: '林夏', visualFingerprint: data.visualFingerprint, ...data,
    }))
    const response = await lockCharacter(jsonRequest('http://localhost/api/ai/lock-character-style', 'POST', { characterId: 'char-1' }))
    expect(response.status).toBe(200)
    expect(mocks.characterUpdate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ styleLock: true, lockedReferenceImage: '/api/files/uploaded-ref.png' }),
    }))
  })
})

describe('scene generation reference input', () => {
  beforeEach(() => {
    mocks.requireAuth.mockResolvedValue({ userId: 'user-1' })
    mocks.dramaFindUnique.mockResolvedValue({ style: 'cinematic', styleTemplate: '', artStyle: '', colorScript: '{}' })
    mocks.generateImage.mockResolvedValue('mock-b64')
    mocks.saveMediaFile.mockResolvedValue({ url: '/api/files/db/scene.png' })
    mocks.sceneUpdate.mockResolvedValue({ id: 'scene-1', imageUrl: '/api/files/db/scene.png' })
    mocks.sceneImageCreate.mockResolvedValue({ id: 'scene-image-1' })
    mocks.sceneImageCount.mockResolvedValue(1)
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => { vi.restoreAllMocks(); vi.clearAllMocks() })

  const scene = {
    id: 'scene-1', dramaId: 'drama-1', location: '旧车站', timeOfDay: 'night',
    description: '雨夜的旧车站站台，霓虹灯倒影', prompt: '', imageUrl: null,
    bible: '{}', bibleVersion: 0,
  }

  it('locked scene reference is the first edits input, caller refs follow', async () => {
    mocks.sceneFindUnique.mockResolvedValue({ ...scene, styleLock: true, lockedReferenceImage: '/api/files/scene-locked.png' })
    const response = await generateSceneImage(jsonRequest('http://localhost/api/ai/generate-scene-image', 'POST', {
      sceneId: 'scene-1', referenceImages: ['https://example.com/extra.png', '/api/files/scene-locked.png'],
    }))
    expect(response.status).toBe(200)
    expect(mocks.generateImage).toHaveBeenCalledWith(expect.any(String), expect.any(String), expect.objectContaining({
      referenceImages: ['/api/files/scene-locked.png', 'https://example.com/extra.png'],
    }))
    const body = await response.json()
    expect(body.usedLockedReference).toBe(true)
    expect(body.referenceCount).toBe(2)
  })

  it('unlocked stock reference does not silently participate', async () => {
    mocks.sceneFindUnique.mockResolvedValue({ ...scene, styleLock: false, lockedReferenceImage: '/api/files/scene-locked.png' })
    const response = await generateSceneImage(jsonRequest('http://localhost/api/ai/generate-scene-image', 'POST', { sceneId: 'scene-1' }))
    expect(response.status).toBe(200)
    expect(mocks.generateImage).toHaveBeenCalledWith(expect.any(String), expect.any(String), expect.objectContaining({
      referenceImages: undefined,
    }))
    expect((await response.json()).usedLockedReference).toBe(false)
  })
})
