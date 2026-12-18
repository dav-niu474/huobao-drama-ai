import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { aiClient, userIdContext, generationContext } from '@/lib/ai-config'
import { requireAuth } from '@/lib/auth-helpers'
import { saveMediaFile } from '@/lib/file-storage'

const fields = { front: 'frontImageUrl', side: 'sideImageUrl', back: 'backImageUrl' } as const
type View = keyof typeof fields

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth()
    if (auth.error) return auth.error
    return await userIdContext.run(auth.userId, async () => {
      const body = await request.json() as { characterId?: string; views?: View[] }
      if (!body.characterId) return NextResponse.json({ error: 'characterId is required' }, { status: 400 })
      const views = body.views ?? ['front', 'side', 'back']
      if (!Array.isArray(views) || !views.length || views.some((v) => !Object.hasOwn(fields, v))) return NextResponse.json({ error: 'views must contain front, side, or back' }, { status: 400 })
      const character = await db.character.findUnique({ where: { id: body.characterId }, include: { drama: { select: { userId: true } } } })
      if (!character) return NextResponse.json({ error: 'Character not found' }, { status: 404 })
      if (character.drama.userId && character.drama.userId !== auth.userId) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      generationContext.enterWith({ dramaId: character.dramaId })
      const labels: Record<View, string> = { front: '正面全身', side: '侧面全身', back: '背面全身' }
      const results: Array<{ view: View; success: true; imageUrl: string } | { view: View; success: false; error: string }> = []
      for (const view of views) {
        try {
          const prompt = `角色${labels[view]}，${character.name}。${character.appearance || ''}。年龄：${character.age || '未设定'}；性别：${character.gender || '未设定'}。纯色白色背景，单人全身，角色设定参考图，保持面部、发型、服装与体型一致，${labels[view]}视角。无文字、无拼图。`
          const image = await aiClient.generateImage(prompt, 'blurry, extra limbs, text, watermark, multiple people', { width: 1024, height: 1024, referenceImages: character.imageUrl ? [character.imageUrl] : undefined })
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
