import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { aiClient, userIdContext, generationContext } from '@/lib/ai-config'
import { requireAuth } from '@/lib/auth-helpers'
import { saveMediaFile } from '@/lib/file-storage'
import { checkGeneratedImageQuality, getImageNegativePrompt, getImageParameters, type ImageQuality } from '@/lib/image-generation'
import { parsePropBible, parseColorScript, assessPropBible, compilePropSheetPrompt, isPropBibleEmpty } from '@/lib/asset-bible'
import { lockedReferenceImageOf, mergeReferenceImages } from '@/lib/reference-lock'

// POST /api/ai/generate-prop-sheet - 一张白底多角度道具设定图（正/侧/背+标志细节特写），即道具锚点。默认只生成 1 张。
export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth()
    if (auth.error) return auth.error
    return await userIdContext.run(auth.userId, async () => {
    const { propId, style, prompt, quality: requestedQuality, referenceImages, count: requestedCount } = await request.json() as {
      propId: string
      style?: string
      prompt?: string
      quality?: ImageQuality
      referenceImages?: string[]
      count?: number
    }
    // 一张设定图定版：默认只生成 1 张；候选数由用户在成本弹窗明确选择（1-4），弹窗张数=实际生成数
    const count = requestedCount ?? 1
    if (!Number.isInteger(count) || count < 1 || count > 4) {
      return NextResponse.json({ error: 'count must be an integer from 1 to 4' }, { status: 400 })
    }
    const quality: ImageQuality = requestedQuality === 'high' ? 'high' : 'standard'
    if (!propId) return NextResponse.json({ error: 'propId is required' }, { status: 400 })
    const prop = await db.prop.findUnique({ where: { id: propId } })
    if (!prop) return NextResponse.json({ error: 'Prop not found' }, { status: 404 })
    const bibleVersion = ((prop as any).bibleVersion as number) || 0
    // 圣经质量门：存量空圣经不堵死（旧 description>=8 即可，带警告）；
    // 已有圣经但未达标则 400 给修复路径，绝不打上游浪费生成费。
    const storedBible = parsePropBible((prop as any).bible ?? '{}')
    const bibleEmpty = isPropBibleEmpty(storedBible)
    const bible = bibleEmpty
      ? parsePropBible((prop as any).bible ?? '{}', {
          description: prop.description, category: prop.category,
        })
      : storedBible
    const bibleAssessment = assessPropBible(bible)
    const bibleWarnings: string[] = []
    if (bibleEmpty) {
      if (!prop.description?.trim() || prop.description.trim().length < 8) {
        return NextResponse.json({
          error: '道具描述不完整：至少需要8字外观描述',
          fix: '先补全道具描述（材质/颜色/标志细节），或点「一键补全圣经」再生成，避免无效抽卡',
          bibleAssessment, bibleVersion,
        }, { status: 400 })
      }
      bibleWarnings.push('道具圣经为空，本次按旧道具描述生成；建议先一键补全圣经锁定锚点')
    } else if (!bibleAssessment.ready) {
      return NextResponse.json({
        error: `道具圣经未达标（完整度 ${bibleAssessment.score}）：缺 ${bibleAssessment.missing.join('、')}`,
        fix: '在道具卡补全圣经缺失字段，或点「一键补全圣经」，达标后再生成',
        bibleAssessment, bibleVersion,
      }, { status: 400 })
    }
    generationContext.enterWith({ dramaId: prop.dramaId })
    const drama = await (db.drama.findUnique as any)({
      where: { id: prop.dramaId },
      select: { style: true, styleTemplate: true, artStyle: true, colorScript: true },
    })

    // 锁定参考图作 edits 输入（referenceImages 经 openai provider 走 images/edits），
    // 与调用方临时参考图合并去重，锁定图在前。
    const isUsableRef = (url: unknown): url is string =>
      typeof url === 'string' && !!url.trim() &&
      (url.startsWith('data:') || url.startsWith('http') || url.startsWith('/api/files/'))
    const finalReferenceImages = mergeReferenceImages(lockedReferenceImageOf(prop as any), Array.isArray(referenceImages) ? referenceImages : []).filter(isUsableRef)

    // 提示词由圣经编译器分层编译，用户可编辑提示词作为 override 层追加，不替换锚点层。
    const compiledSheet = compilePropSheetPrompt({
      name: prop.name,
      bible,
      colorScript: parseColorScript(drama?.colorScript ?? '{}'),
      projectStyle: style || drama?.styleTemplate || drama?.artStyle || drama?.style || undefined,
      editablePrompt: prompt?.trim() || undefined,
    })
    const sheetPrompt = compiledSheet.prompt
    const sheetNegativePrompt = compiledSheet.negativePrompt || getImageNegativePrompt('prop_sheet')
    const compiled = {
      coverage: compiledSheet.coverage,
      missingLayers: compiledSheet.missingLayers,
      layers: compiledSheet.layers,
      ready: compiledSheet.ready,
      ...(compiledSheet.fix ? { fix: compiledSheet.fix } : {}),
    }
    const sheetParameters = getImageParameters('prop_sheet', quality)

    const candidates: Array<{ candidateIndex: number; imageUrl: string }> = []
    const qualityWarnings: string[] = []
    for (let candidateIndex = 0; candidateIndex < count; candidateIndex++) {
      let sheetBase64: string
      try {
        sheetBase64 = await aiClient.generateImage(sheetPrompt, sheetNegativePrompt, {
          width: sheetParameters.width,
          height: sheetParameters.height,
          quality: sheetParameters.quality,
          referenceImages: finalReferenceImages.length ? finalReferenceImages : undefined,
        })
      } catch (error: unknown) {
        // Handle async task — return taskId for client-side polling
        if (error instanceof Error && error.name === 'AsyncTaskError' && error.message.startsWith('ASYNC_TASK:')) {
          const taskId = error.message.replace('ASYNC_TASK:', '')
          return NextResponse.json({
            status: 'processing',
            taskId,
            category: 'image',
            propId,
            compiled, bibleVersion, bibleAssessment, warnings: bibleWarnings,
            message: '道具设定图生成中，请稍后查询',
          })
        }
        throw error
      }
      const sheetQuality = checkGeneratedImageQuality(sheetBase64, { targetRatio: sheetParameters.width / sheetParameters.height })
      qualityWarnings.push(...sheetQuality.warnings.map((warning) => `sheet: ${warning}`))
      const saved = await saveMediaFile(sheetBase64, {
        mimeType: 'image/png', category: 'props', dramaId: prop.dramaId,
        filename: `prop_sheet_${propId}_${Date.now()}_${candidateIndex}`,
      })
      candidates.push({ candidateIndex, imageUrl: saved.url })
    }
    const sheetImageUrl = candidates[0].imageUrl
    // 设定图即锚点：imageUrl 同步指向它，下游分镜直接引用这一张
    const updatedProp = await (db.prop.update as any)({
      where: { id: propId },
      data: { imageUrl: sheetImageUrl, sheetImageUrl, imagePrompt: sheetPrompt },
    })

    return NextResponse.json({
      prop: updatedProp,
      sheetImageUrl,
      candidates: candidates.map((c) => ({ ...c, selected: c.candidateIndex === 0 })),
      count,
      referenceImages: finalReferenceImages,
      qualityWarnings: [...bibleWarnings, ...qualityWarnings],
      warnings: bibleWarnings,
      compiled, bibleVersion, bibleAssessment,
    })
    })
  } catch (error) {
    console.error('Failed to generate prop sheet:', error)
    const message = error instanceof Error ? error.message : String(error)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
