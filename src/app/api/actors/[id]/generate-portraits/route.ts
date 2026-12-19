import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { aiClient, friendlyUpstreamError, userIdContext } from '@/lib/ai-config'
import { buildActorImagePrompt, parseActorModels, type ActorShotType } from '@/lib/actor-modeling'
import { saveMediaFile } from '@/lib/file-storage'
import { buildImagePrompt, getImageNegativePrompt, getImageParameters, type ImageQuality } from '@/lib/image-generation'

const DEFAULT_SHOTS: ActorShotType[] = ['正面', '侧面', '全身', '表情']

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user) return NextResponse.json({ error: '未登录' }, { status: 401 })
    const { id } = await params
    const actor = await db.actor.findUnique({ where: { id } })
    if (!actor) return NextResponse.json({ error: '演员不存在' }, { status: 404 })
    if (actor.userId !== (session.user as any).id) return NextResponse.json({ error: '只能为自己的演员生成定妆照' }, { status: 403 })
    const body = await req.json().catch(() => ({})) as { shotTypes?: unknown; prompt?: string; quality?: ImageQuality }
    const quality: ImageQuality = body.quality === 'high' ? 'high' : 'standard'
    const requested = Array.isArray(body.shotTypes) && body.shotTypes.length > 0 ? body.shotTypes : DEFAULT_SHOTS
    const shotTypes = requested.filter((shot): shot is ActorShotType => DEFAULT_SHOTS.includes(shot as ActorShotType))
    if (!shotTypes.length) return NextResponse.json({ error: 'shotTypes 无效' }, { status: 400 })
    const parsed = parseActorModels(actor)
    let images = Array.isArray(parsed.referenceImages) ? [...parsed.referenceImages] : []
    const results: Array<{ shotType: ActorShotType; imageUrl?: string; error?: string }> = []
    await userIdContext.run((session.user as any).id, async () => {
      for (const shotType of shotTypes) {
        try {
          const parameters = getImageParameters('actor_portrait', quality)
          const generated = await aiClient.generateImage(buildImagePrompt({ purpose: 'actor_portrait', editablePrompt: body.prompt?.trim() || buildActorImagePrompt(parsed, shotType), anchors: { face: parsed.appearanceModel?.faceShape, hairstyle: parsed.appearanceModel?.hairstyle, signature: parsed.appearanceModel?.signatureFeatures } }), getImageNegativePrompt('actor_portrait'), parameters)
          const saved = await saveMediaFile(generated, { mimeType: 'image/png', category: 'actors', filename: `actor_${actor.id}_${shotType}_${Date.now()}` })
          images.push({ url: saved.url, label: shotType, isAnchor: shotType === '正面', generatedAt: new Date().toISOString() })
          results.push({ shotType, imageUrl: saved.url })
        } catch (error: any) {
          results.push({ shotType, error: error?.status ? friendlyUpstreamError(error.status, error.message || '') : (error?.message || '生成失败') })
        }
      }
    })
    const updated = await db.actor.update({ where: { id }, data: { referenceImages: JSON.stringify(images) } })
    return NextResponse.json({ results, actor: parseActorModels(updated) })
  } catch (error: any) {
    console.error('[actors/generate-portraits] error:', error)
    return NextResponse.json({ error: error?.message || '定妆照生成失败' }, { status: 500 })
  }
}
