import { NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth-helpers'
import { db } from '@/lib/db'

export const maxDuration = 60

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth()
  if (auth.error) return auth.error
  const { id: dramaId } = await params
  const drama = await db.drama.findUnique({ where: { id: dramaId }, select: { id: true, userId: true } })
  if (!drama) return NextResponse.json({ error: '项目不存在' }, { status: 404 })
  if (drama.userId && drama.userId !== auth.userId && auth.role !== 'admin') {
    return NextResponse.json({ error: '无权访问' }, { status: 403 })
  }
  try {
    const result = await db.$transaction(async (tx) => {
      const episodes = await tx.episode.findMany({
        where: { dramaId }, select: { id: true, episodeNumber: true },
        orderBy: [{ episodeNumber: 'asc' }, { createdAt: 'asc' }],
      })
      const moving = episodes.map((ep, i) => ({ id: ep.id, from: ep.episodeNumber, to: i + 1 })).filter(x => x.from !== x.to)
      for (let i = 0; i < moving.length; i++) {
        await tx.episode.update({ where: { id: moving[i].id }, data: { episodeNumber: -(i + 1) } })
      }
      for (const item of moving) {
        await tx.episode.update({ where: { id: item.id }, data: { episodeNumber: item.to } })
      }
      await tx.drama.update({ where: { id: dramaId }, data: { totalEpisodes: episodes.length } })
      return { total: episodes.length, changed: moving.length }
    }, { maxWait: 10000, timeout: 120000 })
    return NextResponse.json({ success: true, ...result })
  } catch (err) {
    console.error('[renumber-episodes] Failed:', err)
    return NextResponse.json({ error: '整理集号失败: ' + (err instanceof Error ? err.message : String(err)) }, { status: 500 })
  }
}
