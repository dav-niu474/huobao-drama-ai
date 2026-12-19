import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAuth } from '@/lib/auth-helpers'
import { saveMediaFile } from '@/lib/file-storage'
import { isAllowedImageMimeType, MAX_IMAGE_BYTES } from '@/lib/image-generation'

const IMAGE_FIELDS = new Set(['imageUrl', 'sheetImageUrl', 'lockedReferenceImage', 'frontImageUrl', 'sideImageUrl', 'backImageUrl', 'firstFrameUrl', 'lastFrameUrl'])
const STORYBOARD_FIELDS = new Set(['firstFrameUrl', 'lastFrameUrl', 'videoUrl', 'ttsAudioUrl'])
const CHARACTER_FIELDS = new Set(['imageUrl', 'sheetImageUrl', 'lockedReferenceImage', 'frontImageUrl', 'sideImageUrl', 'backImageUrl'])
const SCENE_FIELDS = new Set(['imageUrl', 'lockedReferenceImage'])
const PROP_FIELDS = new Set(['imageUrl', 'sheetImageUrl', 'lockedReferenceImage'])

function invalidField(fieldType: string): NextResponse {
  return NextResponse.json({ error: `Unknown fieldType: ${fieldType}` }, { status: 400 })
}

/** 存量剧集 userId 可空（兼容旧数据）；有归属时只允许本人上传覆盖。 */
function forbidden(ownerId: string | null | undefined, userId: string): NextResponse | null {
  return ownerId && ownerId !== userId
    ? NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    : null
}

// POST /api/upload — 上传图片/媒体到角色/场景/道具/分镜字段。
// fieldType=lockedReferenceImage 即上传参考图并锁定（styleLock=true），
// 后续生成以它作参考输入；解锁走 /api/ai/lock-*-style DELETE（保留参考图）。
export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth()
    if (auth.error) return auth.error

    const form = await request.formData()
    const file = form.get('file')
    const characterId = String(form.get('characterId') || '')
    const sceneId = String(form.get('sceneId') || '')
    const propId = String(form.get('propId') || '')
    const storyboardId = String(form.get('storyboardId') || '')
    const fieldType = String(form.get('fieldType') || '')

    if (!(file instanceof File)) return NextResponse.json({ error: 'file is required' }, { status: 400 })
    if (!fieldType || (!CHARACTER_FIELDS.has(fieldType) && !SCENE_FIELDS.has(fieldType) && !PROP_FIELDS.has(fieldType) && !STORYBOARD_FIELDS.has(fieldType))) {
      return invalidField(fieldType)
    }
    const hasOneTarget = [characterId, sceneId, propId, storyboardId].filter(Boolean).length === 1
    if (!hasOneTarget) return NextResponse.json({ error: 'Exactly one target id is required' }, { status: 400 })

    const mimeType = (file.type || '').toLowerCase()
    if (IMAGE_FIELDS.has(fieldType) && !isAllowedImageMimeType(mimeType)) {
      return NextResponse.json({ error: 'Only PNG, JPEG, GIF, or WebP images are allowed' }, { status: 400 })
    }
    if (file.size === 0) return NextResponse.json({ error: 'File is empty' }, { status: 400 })
    if (file.size > MAX_IMAGE_BYTES) return NextResponse.json({ error: 'File size must be 20MB or less' }, { status: 400 })

    const bytes = Buffer.from(await file.arrayBuffer())

    if (characterId) {
      if (!CHARACTER_FIELDS.has(fieldType)) return invalidField(fieldType)
      const character = await db.character.findUnique({ where: { id: characterId }, include: { drama: { select: { userId: true } } } })
      if (!character) return NextResponse.json({ error: 'Character not found' }, { status: 404 })
      const denied = forbidden(character.drama?.userId, auth.userId)
      if (denied) return denied
      const saved = await saveMediaFile(bytes, { mimeType, category: 'characters', dramaId: character.dramaId, filename: `upload_${characterId}_${Date.now()}` })
      const data: Record<string, unknown> = { [fieldType]: saved.url }
      if (fieldType === 'lockedReferenceImage') data.styleLock = true
      const updated = await (db.character.update as any)({ where: { id: characterId }, data })
      return NextResponse.json({ url: saved.url, character: updated })
    }

    if (sceneId) {
      if (!SCENE_FIELDS.has(fieldType)) return invalidField(fieldType)
      const scene = await db.scene.findUnique({ where: { id: sceneId }, include: { drama: { select: { userId: true } } } })
      if (!scene) return NextResponse.json({ error: 'Scene not found' }, { status: 404 })
      const denied = forbidden(scene.drama?.userId, auth.userId)
      if (denied) return denied
      const saved = await saveMediaFile(bytes, { mimeType, category: 'scenes', dramaId: scene.dramaId, filename: `upload_${sceneId}_${Date.now()}` })
      const data: Record<string, unknown> = { [fieldType]: saved.url }
      if (fieldType === 'lockedReferenceImage') data.styleLock = true
      const updated = await db.scene.update({ where: { id: sceneId }, data: data as any })
      return NextResponse.json({ url: saved.url, scene: updated })
    }

    if (propId) {
      if (!PROP_FIELDS.has(fieldType)) return invalidField(fieldType)
      const prop = await (db as any).prop.findUnique({ where: { id: propId }, include: { drama: { select: { userId: true } } } })
      if (!prop) return NextResponse.json({ error: 'Prop not found' }, { status: 404 })
      const denied = forbidden(prop.drama?.userId, auth.userId)
      if (denied) return denied
      const saved = await saveMediaFile(bytes, { mimeType, category: 'props', dramaId: prop.dramaId, filename: `upload_${propId}_${Date.now()}` })
      const data: Record<string, unknown> = { [fieldType]: saved.url }
      if (fieldType === 'lockedReferenceImage') data.styleLock = true
      const updated = await (db as any).prop.update({ where: { id: propId }, data })
      return NextResponse.json({ url: saved.url, prop: updated })
    }

    if (storyboardId) {
      if (!STORYBOARD_FIELDS.has(fieldType)) return invalidField(fieldType)
      const storyboard = await db.storyboard.findUnique({ where: { id: storyboardId }, include: { episode: { select: { dramaId: true, drama: { select: { userId: true } } } } } })
      if (!storyboard) return NextResponse.json({ error: 'Storyboard not found' }, { status: 404 })
      const denied = forbidden(storyboard.episode.drama?.userId, auth.userId)
      if (denied) return denied
      const saved = await saveMediaFile(bytes, { mimeType, category: 'storyboards', dramaId: storyboard.episode.dramaId, filename: `upload_${storyboardId}_${Date.now()}` })
      const updated = await db.storyboard.update({ where: { id: storyboardId }, data: { [fieldType]: saved.url } as any })
      return NextResponse.json({ url: saved.url, storyboard: updated })
    }

    return invalidField(fieldType)
  } catch (error) {
    console.error('Failed to upload media:', error)
    const message = error instanceof Error ? error.message : 'Failed to upload media'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
