import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { actorCompleteness, actorToCharacterData } from '@/lib/actor-modeling'
import { POST } from '@/app/api/dramas/[id]/hire-actor/route'

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  dramaFindUnique: vi.fn(),
  actorFindUnique: vi.fn(),
  characterCreate: vi.fn(),
}))
vi.mock('next-auth', () => ({ getServerSession: mocks.getServerSession }))
vi.mock('@/lib/auth', () => ({ authOptions: {} }))
vi.mock('@/lib/db', () => ({
  db: {
    drama: { findUnique: mocks.dramaFindUnique },
    actor: { findUnique: mocks.actorFindUnique },
    character: { create: mocks.characterCreate },
  },
}))

const actor = {
  id: 'actor-1', userId: 'user-1', isPublic: false, status: 'ready',
  name: '林夏', gender: '女', ageRange: '25-30', height: '168cm', bodyType: '纤细',
  appearanceModel: JSON.stringify({ faceShape: '鹅蛋脸', hairstyle: '长发', hairColor: '黑色', skinTone: '白皙', temperament: ['冷静'], signatureFeatures: '眼角痣' }),
  performanceModel: JSON.stringify({ personality: '坚韧', genres: ['悬疑'], emotions: ['克制'], dialogueStyle: '简洁', actingNotes: '眼神有戏' }),
  voiceModel: JSON.stringify({ voiceId: 'voice-1', voiceStyle: '清亮', speed: 1, accent: '普通话' }),
  referenceImages: JSON.stringify([{ label: '侧面', url: '/side.png' }, { label: '正面', url: '/front.png' }]),
  visualFingerprint: JSON.stringify({ eye: 'brown' }), styleLock: true,
}

function hire(body: unknown = { actorId: actor.id }) {
  return POST(new NextRequest('http://localhost/api/dramas/drama-1/hire-actor', {
    method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' },
  }), { params: Promise.resolve({ id: 'drama-1' }) })
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.getServerSession.mockResolvedValue({ user: { id: 'user-1', role: 'free' } })
  mocks.dramaFindUnique.mockResolvedValue({ userId: 'user-1' })
  mocks.actorFindUnique.mockResolvedValue({ ...actor })
  mocks.characterCreate.mockImplementation(async ({ data }) => ({ id: 'character-1', ...data }))
})

describe('POST /api/dramas/[id]/hire-actor', () => {
  it.each([null, { user: {} }])('rejects missing login identity: %j', async session => {
    mocks.getServerSession.mockResolvedValue(session)
    expect((await hire()).status).toBe(401)
    expect(mocks.dramaFindUnique).not.toHaveBeenCalled()
    expect(mocks.characterCreate).not.toHaveBeenCalled()
  })

  it('returns 404 when the drama does not exist', async () => {
    mocks.dramaFindUnique.mockResolvedValue(null)
    expect((await hire()).status).toBe(404)
    expect(mocks.actorFindUnique).not.toHaveBeenCalled()
    expect(mocks.characterCreate).not.toHaveBeenCalled()
  })

  it('rejects dramas owned by another user before looking up the actor', async () => {
    mocks.dramaFindUnique.mockResolvedValue({ userId: 'other-user' })
    expect((await hire()).status).toBe(403)
    expect(mocks.actorFindUnique).not.toHaveBeenCalled()
    expect(mocks.characterCreate).not.toHaveBeenCalled()
  })

  it('allows an admin to access another user’s drama, matching existing drama routes', async () => {
    mocks.getServerSession.mockResolvedValue({ user: { id: 'user-1', role: 'admin' } })
    mocks.dramaFindUnique.mockResolvedValue({ userId: 'other-user' })
    expect((await hire()).status).toBe(201)
  })

  it('allows legacy dramas without an owner, matching existing drama routes', async () => {
    mocks.dramaFindUnique.mockResolvedValue({ userId: null })
    expect((await hire()).status).toBe(201)
  })

  it.each([
    null, [], 'actor-1', {}, { actorId: null }, { actorId: 1 }, { actorId: ' ' },
    { actorId: actor.id, roleName: null }, { actorId: actor.id, roleName: 1 },
    { actorId: actor.id, roleName: ' ' }, { actorId: actor.id, role: null },
    { actorId: actor.id, role: {} }, { actorId: actor.id, role: '' },
  ])('rejects invalid input: %j', async body => {
    expect((await hire(body)).status).toBe(400)
    expect(mocks.actorFindUnique).not.toHaveBeenCalled()
    expect(mocks.characterCreate).not.toHaveBeenCalled()
  })

  it('returns 400 for malformed JSON', async () => {
    const response = await POST(new NextRequest('http://localhost/api/dramas/drama-1/hire-actor', {
      method: 'POST', body: '{', headers: { 'Content-Type': 'application/json' },
    }), { params: Promise.resolve({ id: 'drama-1' }) })
    expect(response.status).toBe(400)
    expect(mocks.characterCreate).not.toHaveBeenCalled()
  })

  it('returns 404 when the actor does not exist', async () => {
    mocks.actorFindUnique.mockResolvedValue(null)
    expect((await hire()).status).toBe(404)
    expect(mocks.characterCreate).not.toHaveBeenCalled()
  })

  it.each(['free', 'admin'])('rejects another user’s private actor even for %s', async role => {
    mocks.getServerSession.mockResolvedValue({ user: { id: 'user-1', role } })
    mocks.actorFindUnique.mockResolvedValue({ ...actor, userId: 'other-user', status: 'draft' })
    const response = await hire()
    expect(response.status).toBe(403)
    expect(await response.json()).not.toHaveProperty('completeness')
    expect(mocks.characterCreate).not.toHaveBeenCalled()
  })

  it('allows a public actor owned by another user', async () => {
    mocks.actorFindUnique.mockResolvedValue({ ...actor, userId: 'other-user', isPublic: true })
    expect((await hire()).status).toBe(201)
  })

  it('returns completeness and missing fields when an actor is not ready', async () => {
    const draft = { ...actor, status: 'draft', voiceModel: '{}' }
    mocks.actorFindUnique.mockResolvedValue(draft)
    const response = await hire()
    const body = await response.json()
    expect(response.status).toBe(400)
    expect(body.completeness).toEqual(actorCompleteness(draft))
    expect(body.completeness.missing).toContain('voiceModel.voiceId')
    expect(body.error).toContain(`${body.completeness.score}%`)
    expect(mocks.characterCreate).not.toHaveBeenCalled()
  })

  it('requires ready status even when completeness is 100%', async () => {
    mocks.actorFindUnique.mockResolvedValue({ ...actor, status: 'draft' })
    const response = await hire()
    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ completeness: { score: 100, missing: [] } })
    expect(mocks.characterCreate).not.toHaveBeenCalled()
  })

  it('copies modeling fields into the target drama and defaults to the actor name and supporting role', async () => {
    const response = await hire()
    expect(response.status).toBe(201)
    expect(mocks.dramaFindUnique).toHaveBeenCalledWith({
      where: { id: 'drama-1' }, select: { userId: true },
    })
    expect(mocks.actorFindUnique).toHaveBeenCalledWith({ where: { id: actor.id } })
    expect(mocks.characterCreate).toHaveBeenCalledExactlyOnceWith({
      data: { ...actorToCharacterData(actor, actor.name, 'supporting'), dramaId: 'drama-1' },
    })
    expect(await response.json()).toEqual({ character: {
      id: 'character-1', dramaId: 'drama-1', name: actor.name, role: 'supporting',
      gender: '女', age: '25-30', appearance: '168cm，纤细，鹅蛋脸，长发，黑色，白皙，眼角痣',
      personality: '坚韧；眼神有戏', voiceStyle: '清亮，普通话，语速1', voiceId: 'voice-1',
      imageUrl: '/front.png', styleLock: true, visualFingerprint: actor.visualFingerprint,
    } })
  })

  it('uses supplied role fields and ignores attempts to override the target drama or copied model data', async () => {
    const response = await hire({
      actorId: ' actor-1 ', roleName: ' 女主 ', role: ' protagonist ',
      dramaId: 'other-drama', userId: 'other-user', imageUrl: '/injected.png',
    })
    expect(response.status).toBe(201)
    expect(mocks.actorFindUnique).toHaveBeenCalledWith({ where: { id: actor.id } })
    expect(await response.json()).toMatchObject({ character: {
      dramaId: 'drama-1', name: '女主', role: 'protagonist', imageUrl: '/front.png',
    } })
    expect(mocks.characterCreate.mock.calls[0][0].data).not.toHaveProperty('userId')
  })
})
