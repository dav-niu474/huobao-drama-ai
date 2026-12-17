import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { actorCompleteness, parseActorModels } from '@/lib/actor-modeling'

const DEFAULT_PAGE_SIZE = 20
const MAX_PAGE_SIZE = 50

const publicActorSelect = {
  id: true,
  name: true,
  gender: true,
  ageRange: true,
  height: true,
  bodyType: true,
  appearanceModel: true,
  performanceModel: true,
  voiceModel: true,
  referenceImages: true,
  visualFingerprint: true,
  styleLock: true,
  status: true,
  tags: true,
  createdAt: true,
  updatedAt: true,
}

function positiveInteger(value: string | null, fallback: number): number {
  if (value === null || !/^\d+$/.test(value)) return fallback
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback
}

function serializePublicActor(actor: Record<string, any>) {
  const parsed = parseActorModels(actor)
  return {
    id: parsed.id,
    name: parsed.name,
    gender: parsed.gender,
    ageRange: parsed.ageRange,
    height: parsed.height,
    bodyType: parsed.bodyType,
    appearanceModel: parsed.appearanceModel,
    performanceModel: parsed.performanceModel,
    voiceModel: parsed.voiceModel,
    referenceImages: parsed.referenceImages,
    visualFingerprint: parsed.visualFingerprint,
    styleLock: parsed.styleLock,
    status: parsed.status,
    tags: parsed.tags,
    createdAt: parsed.createdAt,
    updatedAt: parsed.updatedAt,
    completeness: actorCompleteness(parsed),
  }
}

/** 公开演员市场列表，无需登录。 */
export async function GET(request: NextRequest) {
  try {
    const params = new URL(request.url).searchParams
    const query = params.get('q')?.trim()
    const tag = params.get('tag')?.trim()
    const page = positiveInteger(params.get('page'), 1)
    const pageSize = Math.min(positiveInteger(params.get('pageSize'), DEFAULT_PAGE_SIZE), MAX_PAGE_SIZE)
    const filters: Record<string, unknown>[] = []

    if (query) {
      filters.push({
        OR: [
          { name: { contains: query } },
          { tags: { contains: query } },
        ],
      })
    }
    if (tag) filters.push({ tags: { contains: tag } })

    const where = {
      isPublic: true,
      status: 'ready',
      ...(filters.length > 0 ? { AND: filters } : {}),
    }
    const [actors, total] = await Promise.all([
      db.actor.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: publicActorSelect,
      }),
      db.actor.count({ where }),
    ])

    return NextResponse.json({
      actors: actors.map(serializePublicActor),
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    })
  } catch (error: any) {
    console.error('[actors/market] GET error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
