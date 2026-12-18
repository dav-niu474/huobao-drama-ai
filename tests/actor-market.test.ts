import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  actorFindMany: vi.fn(),
  actorCount: vi.fn(),
}))

vi.mock('@/lib/db', () => ({
  db: { actor: { findMany: mocks.actorFindMany, count: mocks.actorCount } },
}))

import { GET } from '@/app/api/actors/market/route'

const actors = [
  {
    id: 'actor-public-ready', userId: 'owner-secret', isPublic: true, status: 'ready',
    name: '林夏', gender: '女', ageRange: '25-30', height: '168cm', bodyType: '纤细',
    appearanceModel: JSON.stringify({ faceShape: '鹅蛋脸' }), performanceModel: '{"personality":"坚韧"}',
    voiceModel: '{"voiceId":"voice-1"}', referenceImages: '[{"label":"正面","url":"/front.png"}]',
    visualFingerprint: '{"eye":"brown"}', styleLock: true, tags: '["悬疑"]',
    createdAt: new Date('2026-01-01T00:00:00.000Z'), updatedAt: new Date('2026-02-01T00:00:00.000Z'),
  },
  { id: 'actor-private-ready', userId: 'owner-2', isPublic: false, status: 'ready', name: '私有演员', tags: '[]' },
  { id: 'actor-public-draft', userId: 'owner-3', isPublic: true, status: 'draft', name: '草稿演员', tags: '[]' },
]

function get(url = 'http://localhost/api/actors/market') {
  return GET(new NextRequest(url))
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.actorFindMany.mockImplementation(async ({ where, skip, take }: any) => actors
    .filter(actor => actor.isPublic === where.isPublic && actor.status === where.status)
    .slice(skip, skip + take))
  mocks.actorCount.mockImplementation(async ({ where }: any) => actors
    .filter(actor => actor.isPublic === where.isPublic && actor.status === where.status).length)
})

describe('GET /api/actors/market', () => {
  it('queries and returns only public ready actors without login', async () => {
    const response = await get()
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.actors.map((actor: any) => actor.id)).toEqual(['actor-public-ready'])
    expect(mocks.actorFindMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { isPublic: true, status: 'ready' },
    }))
    expect(mocks.actorCount).toHaveBeenCalledWith({ where: { isPublic: true, status: 'ready' } })
  })

  it('caps pageSize at 50 and applies pagination parameters', async () => {
    const response = await get('http://localhost/api/actors/market?page=2&pageSize=500')
    const body = await response.json()

    expect(body).toMatchObject({ page: 2, pageSize: 50 })
    expect(mocks.actorFindMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 50, take: 50 }))
  })

  it('filters by keyword and tag and omits owner identifiers from returned actors', async () => {
    const response = await get('http://localhost/api/actors/market?q=林夏&tag=悬疑')
    const body = await response.json()
    const query = mocks.actorFindMany.mock.calls[0][0]

    expect(query.where).toMatchObject({
      isPublic: true,
      status: 'ready',
      AND: [
        { OR: [{ name: { contains: '林夏' } }, { tags: { contains: '林夏' } }] },
        { tags: { contains: '悬疑' } },
      ],
    })
    expect(body.actors[0]).not.toHaveProperty('userId')
    expect(body.actors[0]).not.toHaveProperty('isPublic')
    expect(query.select).not.toHaveProperty('userId')
    expect(body.actors[0]).toMatchObject({
      appearanceModel: { faceShape: '鹅蛋脸' },
      performanceModel: { personality: '坚韧' },
      voiceModel: { voiceId: 'voice-1' },
      tags: ['悬疑'],
    })
    expect(body.actors[0].completeness).toHaveProperty('score')
  })
})
