import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { actorCompleteness, actorToCharacterData } from '@/lib/actor-modeling'

// POST /api/dramas/[id]/hire-actor — Create a drama character from an actor.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions)
    const user = session?.user as { id?: string; role?: string } | undefined
    if (!user?.id) {
      return NextResponse.json({ error: '未登录' }, { status: 401 })
    }

    const { id: dramaId } = await params
    const drama = await db.drama.findUnique({
      where: { id: dramaId },
      select: { userId: true },
    })
    if (!drama) {
      return NextResponse.json({ error: '项目不存在' }, { status: 404 })
    }
    // Match dramas/[id]: admins and legacy projects without an owner are allowed.
    if (user.role !== 'admin' && drama.userId && drama.userId !== user.id) {
      return NextResponse.json({ error: '无权访问此项目' }, { status: 403 })
    }

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: '请求体必须为有效 JSON' }, { status: 400 })
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: '请求体必须为对象' }, { status: 400 })
    }
    const { actorId, roleName, role } = body as Record<string, unknown>
    if (typeof actorId !== 'string' || !actorId.trim()) {
      return NextResponse.json({ error: 'actorId 为必填字符串' }, { status: 400 })
    }
    if (roleName !== undefined && (typeof roleName !== 'string' || !roleName.trim())) {
      return NextResponse.json({ error: 'roleName 必须为非空字符串' }, { status: 400 })
    }
    if (role !== undefined && (typeof role !== 'string' || !role.trim())) {
      return NextResponse.json({ error: 'role 必须为非空字符串' }, { status: 400 })
    }

    const actor = await db.actor.findUnique({ where: { id: actorId.trim() } })
    if (!actor) {
      return NextResponse.json({ error: '演员不存在' }, { status: 404 })
    }
    if (!actor.isPublic && actor.userId !== user.id) {
      return NextResponse.json({ error: '无权访问此演员' }, { status: 403 })
    }
    if (actor.status !== 'ready') {
      const completeness = actorCompleteness(actor)
      return NextResponse.json({
        error: `演员尚未就绪，请完善演员资料并设为 ready（完整度 ${completeness.score}%）`,
        completeness,
      }, { status: 400 })
    }

    const character = await db.character.create({
      data: {
        ...actorToCharacterData(actor, roleName?.trim() ?? actor.name, role?.trim() ?? 'supporting'),
        dramaId,
      },
    })
    return NextResponse.json({ character }, { status: 201 })
  } catch (error) {
    console.error('Failed to hire actor:', error)
    return NextResponse.json({ error: '雇佣演员失败' }, { status: 500 })
  }
}
