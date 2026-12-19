import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { aiClient, userIdContext, generationContext } from '@/lib/ai-config'
import { requireAuth } from '@/lib/auth-helpers'
import { saveMediaFile } from '@/lib/file-storage'
import { assessCharacterAnchor, checkGeneratedImageQuality, getImageNegativePrompt, getImageParameters, type ImageQuality } from '@/lib/image-generation'
import { parseCharacterBible, parseColorScript, assessCharacterBible, compileCharacterSheetPrompt, isCharacterBibleEmpty } from '@/lib/asset-bible'
import { lockedReferenceImageOf, mergeReferenceImages } from '@/lib/reference-lock'

// POST /api/ai/generate-character-sheet - 一张设定图（头像特写+正/侧/背同图），即角色锚点。默认只生成 1 张。
export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth()
    if (auth.error) return auth.error
    return await userIdContext.run(auth.userId, async () => {
    const { characterId, style, prompt, quality: requestedQuality, referenceImages, count: requestedCount } = await request.json() as {
      characterId: string
      style?: string
      prompt?: string
      quality?: ImageQuality
      referenceImages?: string[]
      count?: number
    }
    // 一张设定图定版：默认只生成 1 张；候选数由用户在成本弹窗明确选择（1-4）
    const count = requestedCount ?? 1
    if (!Number.isInteger(count) || count < 1 || count > 4) {
      return NextResponse.json({ error: 'count must be an integer from 1 to 4' }, { status: 400 })
    }
    const quality: ImageQuality = requestedQuality === 'high' ? 'high' : 'standard'
    if (!characterId) return NextResponse.json({ error: 'characterId is required' }, { status: 400 })
    const character = await db.character.findUnique({ where: { id: characterId } })
    if (!character) return NextResponse.json({ error: 'Character not found' }, { status: 404 })
    const anchorAssessment = assessCharacterAnchor(character)
    const bibleVersion = ((character as any).bibleVersion as number) || 0
    // 圣经质量门：存量空圣经不堵死（旧 appearance>=8 即可，带警告）；
    // 已有圣经但未达标则 400 给修复路径，绝不打上游浪费生成费。
    const storedBible = parseCharacterBible((character as any).bible ?? '{}')
    const bibleEmpty = isCharacterBibleEmpty(storedBible)
    const bible = bibleEmpty
      ? parseCharacterBible((character as any).bible ?? '{}', {
          appearance: character.appearance, personality: character.personality,
          age: character.age, gender: character.gender, voiceStyle: character.voiceStyle,
        })
      : storedBible
    const bibleAssessment = assessCharacterBible(bible)
    const bibleWarnings: string[] = []
    if (bibleEmpty) {
      if (!character.appearance?.trim() || character.appearance.trim().length < 8) {
        return NextResponse.json({
          error: '角色描述不完整：至少需要8字外貌描述',
          fix: '先补全角色描述（发型/服装/标记），或点「一键补全圣经」再生成，避免无效抽卡',
          anchorAssessment, bibleAssessment, bibleVersion,
        }, { status: 400 })
      }
      bibleWarnings.push('角色圣经为空，本次按旧外貌描述生成；建议先一键补全圣经锁定锚点')
    } else if (!bibleAssessment.ready) {
      return NextResponse.json({
        error: `角色圣经未达标（完整度 ${bibleAssessment.score}）：缺 ${bibleAssessment.missing.join('、')}`,
        fix: '在角色卡补全圣经缺失字段，或点「一键补全圣经」，达标后再生成',
        anchorAssessment, bibleAssessment, bibleVersion,
      }, { status: 400 })
    }
    generationContext.enterWith({ dramaId: character.dramaId })
    const drama = await (db.drama.findUnique as any)({
      where: { id: character.dramaId },
      select: { style: true, styleTemplate: true, artStyle: true, colorScript: true },
    })

    // Build character description for the appearance record
    const appearanceDesc = character.appearance || `${character.name}, ${character.gender}`
    const characterDescription = [
      appearanceDesc,
      character.personality ? `性格: ${character.personality}` : '',
      character.age ? `年龄: ${character.age}` : '',
      character.gender ? `性别: ${character.gender}` : '',
    ]
      .filter(Boolean)
      .join('。')

    // 已锁定参考图作生成输入（edits）且优先于调用方临时参考图；未锁定不参与。
    const lockedReference = lockedReferenceImageOf(character)
    const finalReferenceImages = mergeReferenceImages(lockedReference, referenceImages)
    // 提示词由圣经编译器分层编译（身份/外貌/服装/构图/光线/风格/质量/负面），
    // 用户可编辑提示词作为 override 层追加，不替换锚点层。
    const compiledSheet = compileCharacterSheetPrompt({
      name: character.name,
      bible,
      colorScript: parseColorScript(drama?.colorScript ?? '{}'),
      projectStyle: style || drama?.styleTemplate || drama?.artStyle || drama?.style || 'cinematic',
      editablePrompt: prompt?.trim() || undefined,
    })
    const sheetPrompt = compiledSheet.prompt
    const sheetNegativePrompt = compiledSheet.negativePrompt || getImageNegativePrompt('character_sheet')
    const compiled = {
      coverage: compiledSheet.coverage,
      missingLayers: compiledSheet.missingLayers,
      layers: compiledSheet.layers,
      ready: compiledSheet.ready,
      ...(compiledSheet.fix ? { fix: compiledSheet.fix } : {}),
    }
    const sheetParameters = getImageParameters('character_sheet', quality)

    // 只生成设定图本身（默认 1 张）：头像特写+正/侧/背在同一张图内，它就是锚点。
    // 不再额外生成肖像/主图——那是重复成本（2026-12-19 用户定版）。
    const candidates: Array<{ candidateIndex: number; imageUrl: string }> = []
    const qualityWarnings: string[] = []
    for (let candidateIndex = 0; candidateIndex < count; candidateIndex++) {
      const sheetBase64 = await aiClient.generateImage(sheetPrompt, sheetNegativePrompt, {
        width: sheetParameters.width,
        height: sheetParameters.height,
        quality: sheetParameters.quality,
        referenceImages: finalReferenceImages.length ? finalReferenceImages : undefined,
      })
      const sheetQuality = checkGeneratedImageQuality(sheetBase64, { targetRatio: sheetParameters.width / sheetParameters.height })
      qualityWarnings.push(...sheetQuality.warnings.map((warning) => `sheet: ${warning}`))
      const saved = await saveMediaFile(sheetBase64, {
        mimeType: 'image/png', category: 'characters', dramaId: character.dramaId,
        filename: `sheet_${characterId}_${Date.now()}_${candidateIndex}`,
      })
      candidates.push({ candidateIndex, imageUrl: saved.url })
    }
    const sheetImageUrl = candidates[0].imageUrl
    const existingCount = await db.characterAppearance.count({ where: { characterId } })
    const sheetAppearance = await db.characterAppearance.create({
      data: {
        characterId, appearanceIndex: existingCount, label: '角色设定图',
        description: characterDescription, imagePrompt: sheetPrompt,
        imageUrl: sheetImageUrl, imageUrls: JSON.stringify(candidates.map((c) => c.imageUrl)), selectedIndex: 0,
      },
    })
    await (db as any).characterImageVersion.updateMany({ where: { characterId, purpose: 'character_sheet', isSelected: true }, data: { isSelected: false } })
    await (db as any).characterImageVersion.createMany({
      data: candidates.map((c) => ({
        characterId, purpose: 'character_sheet', imageUrl: c.imageUrl, prompt: sheetPrompt,
        size: `${sheetParameters.width}x${sheetParameters.height}`,
        referenceImages: JSON.stringify(finalReferenceImages), candidateIndex: c.candidateIndex,
        isSelected: c.candidateIndex === 0,
      })),
    })
    // 设定图即锚点：imageUrl 同步指向它，下游分镜/视频直接引用这一张
    await (db.character.update as any)({
      where: { id: characterId },
      data: { imageUrl: sheetImageUrl, sheetImageUrl, imagePrompt: sheetPrompt },
    })

    return NextResponse.json({
      sheet: { ...sheetAppearance, imageUrls: JSON.parse(sheetAppearance.imageUrls) },
      sheetImageUrl,
      candidates: candidates.map((c) => ({ ...c, selected: c.candidateIndex === 0 })),
      count, anchorAssessment, qualityWarnings: [...bibleWarnings, ...qualityWarnings],
      referenceCount: finalReferenceImages.length, usedLockedReference: Boolean(lockedReference),
      compiled, bibleVersion, bibleAssessment,
    })
    })
  } catch (error) {
    console.error('Failed to generate character sheet:', error)
    const message = error instanceof Error ? error.message : String(error)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
