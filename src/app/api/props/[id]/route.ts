// ============================================================
// Single Prop API
// PATCH /api/props/[id] — Update a prop
// DELETE /api/props/[id] — Delete a prop
// ============================================================

import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { parsePropBible, bibleSummary } from '@/lib/asset-bible'

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await request.json()

    // Only allow updating specific fields
    const allowedFields = ['name', 'category', 'description', 'imagePrompt', 'imageUrl', 'sheetImageUrl', 'lockedReferenceImage', 'styleLock']
    const data: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(body)) {
      if (allowedFields.includes(key)) {
        data[key] = value
      }
    }
    if (Object.prototype.hasOwnProperty.call(body, 'bible')) {
      if (!body.bible || typeof body.bible !== 'object' || Array.isArray(body.bible)) return NextResponse.json({ error: 'bible must be an object' }, { status: 400 })
      const existing = await db.prop.findUnique({ where: { id } })
      if (!existing) return NextResponse.json({ error: '道具不存在' }, { status: 404 })
      const bible = parsePropBible({ ...parsePropBible((existing as any).bible ?? '{}'), ...(body.bible as Record<string, unknown>) })
      data.bible = JSON.stringify(bible)
      data.bibleVersion = (((existing as any).bibleVersion as number) || 0) + 1
      const summary = bibleSummary(bible)
      if (summary && data.description === undefined) data.description = summary
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: '没有可更新的字段' }, { status: 400 })
    }

    const prop = await (db.prop.update as any)({
      where: { id },
      data,
    })

    return NextResponse.json({ prop })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error('[props/update] Failed:', message)
    return NextResponse.json({ error: '更新道具失败' }, { status: 500 })
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    await db.prop.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error('[props/delete] Failed:', message)
    return NextResponse.json({ error: '删除道具失败' }, { status: 500 })
  }
}
