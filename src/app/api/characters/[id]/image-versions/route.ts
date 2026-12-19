import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAuth } from '@/lib/auth-helpers'

type RouteContext = { params: Promise<{ id: string }> }

async function getOwnedCharacter(characterId: string, userId: string) {
  const character = await db.character.findUnique({
    where: { id: characterId },
    include: { drama: { select: { userId: true } } },
  })
  if (character?.drama.userId && character.drama.userId !== userId) return { forbidden: true as const }
  return { character }
}

function presentVersion(version: { referenceImages: string | null; size: string | null; [key: string]: unknown }) {
  let referenceImages: string[] = []
  try { referenceImages = version.referenceImages ? JSON.parse(version.referenceImages) : [] } catch { /* tolerate malformed legacy JSON */ }
  const [width, height] = (version.size || '').split('x').map((value) => Number(value) || null)
  return { ...version, referenceImages, width, height, previewUrl: version.imageUrl }
}

// GET /api/characters/[id]/image-versions — history and original-size preview URLs.
export async function GET(_request: NextRequest, { params }: RouteContext) {
  try {
    const auth = await requireAuth()
    if (auth.error) return auth.error
    const { id } = await params
    const access = await getOwnedCharacter(id, auth.userId)
    if (!access.character) return NextResponse.json({ error: 'Character not found' }, { status: 404 })
    if ('forbidden' in access) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const versions = await (db as any).characterImageVersion.findMany({
      where: { characterId: id },
      orderBy: { createdAt: 'desc' },
      take: 100,
    })
    return NextResponse.json({ versions: versions.map(presentVersion) })
  } catch (error) {
    console.error('Failed to list character image versions:', error)
    return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status: 500 })
  }
}

// PATCH /api/characters/[id]/image-versions — select a stored portrait version.
export async function PATCH(request: NextRequest, { params }: RouteContext) {
  try {
    const auth = await requireAuth()
    if (auth.error) return auth.error
    const { id } = await params
    const access = await getOwnedCharacter(id, auth.userId)
    if (!access.character) return NextResponse.json({ error: 'Character not found' }, { status: 404 })
    if ('forbidden' in access) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const body = await request.json() as { versionId?: string }
    if (!body.versionId) return NextResponse.json({ error: 'versionId is required' }, { status: 400 })
    const version = await (db as any).characterImageVersion.findFirst({ where: { id: body.versionId, characterId: id } })
    if (!version) return NextResponse.json({ error: 'Image version not found' }, { status: 404 })
    if (version.purpose !== 'portrait') {
      return NextResponse.json({ error: 'Only portrait versions can be selected as the main image' }, { status: 400 })
    }

    await (db as any).characterImageVersion.updateMany({
      where: { characterId: id, purpose: 'portrait', isSelected: true },
      data: { isSelected: false },
    })
    const selected = await (db as any).characterImageVersion.update({ where: { id: version.id }, data: { isSelected: true } })
    const character = await db.character.update({
      where: { id },
      data: { imageUrl: selected.imageUrl, ...(selected.prompt ? { imagePrompt: selected.prompt } : {}) },
    })
    return NextResponse.json({ version: presentVersion(selected), character })
  } catch (error) {
    console.error('Failed to select character image version:', error)
    return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status: 500 })
  }
}
