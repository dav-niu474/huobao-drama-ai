import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { actorCompleteness, parseActorModels } from '@/lib/actor-modeling'

const jsonFields = ['appearanceModel', 'performanceModel', 'voiceModel', 'referenceImages', 'visualFingerprint', 'tags']
function serialize(body: Record<string, any>) {
  const data = { ...body }
  for (const key of jsonFields) if (data[key] !== undefined) data[key] = typeof data[key] === 'string' ? data[key] : JSON.stringify(data[key])
  return data
}

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) return NextResponse.json({ error: '未登录' }, { status: 401 })
    const userId = (session.user as any).id
    const params = new URL(req.url).searchParams
    const search = params.get('search')
    const tag = params.get('tag')
    const status = params.get('status')
    const where: any = { OR: [{ userId }, { isPublic: true }] }
    if (search) where.AND = [{ OR: [{ name: { contains: search } }, { tags: { contains: search } }] }]
    if (tag) where.tags = { contains: tag }
    if (status) where.status = status
    const actors = await db.actor.findMany({ where, orderBy: { updatedAt: 'desc' } })
    return NextResponse.json({ actors: actors.map(actor => ({ ...parseActorModels(actor), completeness: actorCompleteness(actor) })) })
  } catch (error: any) {
    console.error('[actors] GET error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) return NextResponse.json({ error: '未登录' }, { status: 401 })
    const body = await req.json()
    if (!body.name?.trim()) return NextResponse.json({ error: '名称为必填项' }, { status: 400 })
    if (body.status && !['draft', 'ready'].includes(body.status)) return NextResponse.json({ error: '无效状态' }, { status: 400 })
    const data = serialize(body)
    delete data.id; delete data.userId; delete data.createdAt; delete data.updatedAt
    const actor = await db.actor.create({ data: { ...data, name: body.name.trim(), userId: (session.user as any).id } })
    return NextResponse.json({ actor: { ...parseActorModels(actor), completeness: actorCompleteness(actor) } }, { status: 201 })
  } catch (error: any) {
    console.error('[actors] POST error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
