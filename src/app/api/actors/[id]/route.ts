import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { actorCompleteness, parseActorModels } from '@/lib/actor-modeling'

const jsonFields = ['appearanceModel', 'performanceModel', 'voiceModel', 'referenceImages', 'visualFingerprint', 'tags']
function serialize(body: Record<string, any>) {
  const data = { ...body }
  for (const key of jsonFields) if (data[key] !== undefined) data[key] = typeof data[key] === 'string' ? data[key] : JSON.stringify(data[key])
  for (const key of ['id', 'userId', 'createdAt', 'updatedAt']) delete data[key]
  return data
}
async function identity() { return getServerSession(authOptions) }
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await identity()
    if (!session?.user) return NextResponse.json({ error: '未登录' }, { status: 401 })
    const { id } = await params
    const actor = await db.actor.findUnique({ where: { id } })
    if (!actor) return NextResponse.json({ error: '演员不存在' }, { status: 404 })
    const userId = (session.user as any).id
    if (!actor.isPublic && actor.userId !== userId) return NextResponse.json({ error: '无权访问此演员' }, { status: 403 })
    return NextResponse.json({ actor: { ...parseActorModels(actor), completeness: actorCompleteness(actor) } })
  } catch (error: any) {
    console.error('[actors/[id]] GET error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await identity()
    if (!session?.user) return NextResponse.json({ error: '未登录' }, { status: 401 })
    const { id } = await params
    const existing = await db.actor.findUnique({ where: { id } })
    if (!existing) return NextResponse.json({ error: '演员不存在' }, { status: 404 })
    if (existing.userId !== (session.user as any).id) return NextResponse.json({ error: '只能编辑自己的演员' }, { status: 403 })
    const body = await req.json()
    if (body.status && !['draft', 'ready'].includes(body.status)) return NextResponse.json({ error: '无效状态' }, { status: 400 })
    const actor = await db.actor.update({ where: { id }, data: serialize(body) })
    return NextResponse.json({ actor: { ...parseActorModels(actor), completeness: actorCompleteness(actor) } })
  } catch (error: any) {
    console.error('[actors/[id]] PUT error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await identity()
    if (!session?.user) return NextResponse.json({ error: '未登录' }, { status: 401 })
    const { id } = await params
    const existing = await db.actor.findUnique({ where: { id } })
    if (!existing) return NextResponse.json({ error: '演员不存在' }, { status: 404 })
    if (existing.userId !== (session.user as any).id) return NextResponse.json({ error: '只能删除自己的演员' }, { status: 403 })
    await db.actor.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('[actors/[id]] DELETE error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
