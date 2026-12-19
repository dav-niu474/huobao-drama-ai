import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { aiClient, userIdContext, generationContext } from '@/lib/ai-config'
import { requireAuth } from '@/lib/auth-helpers'
import { saveMediaFile } from '@/lib/file-storage'
import { buildCharacterImageAnchors, buildImagePrompt, getImageNegativePrompt, getImageParameters, type ImageQuality } from '@/lib/image-generation'
import { lockedReferenceImageOf, mergeReferenceImages } from '@/lib/reference-lock'

const fields = { front: 'frontImageUrl', side: 'sideImageUrl', back: 'backImageUrl' } as const
type View = keyof typeof fields

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth()
    if (auth.error) return auth.error
    return await userIdContext.run(auth.userId, async () => {
      const body = await request.json() as { characterId?: string; views?: View[]; quality?: ImageQuality; prompt?: string }
      const quality = body.quality === 'high' ? 'high' : 'standard'
      if (!body.characterId) return NextResponse.json({ error: 'characterId is required' }, { status: 400 })
      const views = body.views ?? ['front', 'side', 'back']
      if (!Array.isArray(views) || !views.length || views.some((v) => !Object.hasOwn(fields, v))) return NextResponse.json({ error: 'views must contain front, side, or back' }, { status: 400 })
      const character = await db.character.findUnique({ where: { id: body.characterId }, include: { drama: { select: { userId: true, styleTemplate: true } } } })
      if (!character) return NextResponse.json({ error: 'Character not found' }, { status: 404 })
      if (character.drama.userId && character.drama.userId !== auth.userId) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      generationContext.enterWith({ dramaId: character.dramaId })
      const labels: Record<View, string> = { front: '正面全身', side: '侧面全身', back: '背面全身' }
      const parameters = getImageParameters('character_turnaround', quality)
      const appearance = character.appearance || `${character.name}, ${character.gender}`
      const anchors = buildCharacterImageAnchors(appearance, character.visualFingerprint)
      // 已锁定参考图优先，其次设定图锚点，再主图；只取一张作 edits 输入。
      const viewReference = mergeReferenceImages(lockedReferenceImageOf(character), (character as any).sheetImageUrl, character.imageUrl).slice(0, 1)
      const results: Array<{ view: View; success: true; imageUrl: string } | { view: View; success: false; error: string }> = []
      for (const view of views) {
        try {
          const prompt = buildImagePrompt({ purpose: 'character_turnaround', subject: `${character.name}，${labels[view]}单视图`, description: `${appearance}。年龄：${character.age || '未设定'}；性别：${character.gender || '未设定'}。纯色白色背景，单人全身，${labels[view]}视角。单张画布，不要宫格。`, anchors, projectStyle: character.drama.styleTemplate || undefined, editablePrompt: body.prompt?.trim() || undefined })
          const image = await aiClient.generateImage(prompt, getImageNegativePrompt('character_turnaround'), { width: 1024, height: 1536, quality: parameters.quality, referenceImages: viewReference.length ? viewReference : undefined })
          const saved = await saveMediaFile(image, { mimeType: 'image/png', category: 'characters', dramaId: character.dramaId, filename: `${view}_${character.id}_${Date.now()}` })
          await db.character.update({ where: { id: character.id }, data: { [fields[view]]: saved.url } })
          results.push({ view, success: true, imageUrl: saved.url })
        } catch (error) { results.push({ view, success: false, error: error instanceof Error ? error.message : String(error) }) }
      }
      return NextResponse.json({ results })
    })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status: 500 })
  }
}
