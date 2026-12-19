import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { aiClient, userIdContext, generationContext } from '@/lib/ai-config'
import { requireAuth } from '@/lib/auth-helpers'
import { saveMediaFile } from '@/lib/file-storage'
import { getImageNegativePrompt, getImageParameters, type ImageQuality } from '@/lib/image-generation'
import { parseSceneBible, parseColorScript, assessSceneBible, compileScenePrompt, isSceneBibleEmpty } from '@/lib/asset-bible'
import { lockedReferenceImageOf, mergeReferenceImages } from '@/lib/reference-lock'

// POST /api/ai/generate-scene-image - AI Generate Scene Image
// Generates an image from a scene's prompt and saves it to the scene record
// Updated: supports referenceImages, creates SceneImage record
export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth()
    if (auth.error) return auth.error
    return await userIdContext.run(auth.userId, async () => {
    const { sceneId, style, prompt, quality: requestedQuality, referenceImages } = await request.json() as {
      sceneId: string
      style?: string
      prompt?: string
      quality?: ImageQuality
      referenceImages?: string[]
    }
    const quality: ImageQuality = requestedQuality === 'high' ? 'high' : 'standard'

    if (!sceneId) {
      return NextResponse.json(
        { error: 'sceneId is required' },
        { status: 400 }
      )
    }

    // Get scene
    const scene = await db.scene.findUnique({
      where: { id: sceneId },
    })

    if (!scene) {
      return NextResponse.json({ error: 'Scene not found' }, { status: 404 })
    }

    // 圣经质量门：存量空圣经不堵死（旧 description/prompt 即可，带警告）；
    // 已有圣经但未达标则 400 给修复路径，绝不打上游浪费生成费。
    const bibleVersion = ((scene as any).bibleVersion as number) || 0
    const storedBible = parseSceneBible((scene as any).bible ?? '{}')
    const bibleEmpty = isSceneBibleEmpty(storedBible)
    const bible = bibleEmpty
      ? parseSceneBible((scene as any).bible ?? '{}', {
          location: scene.location, description: scene.description,
          timeOfDay: scene.timeOfDay, prompt: scene.prompt,
        })
      : storedBible
    const bibleAssessment = assessSceneBible(bible)
    const bibleWarnings: string[] = []
    if (bibleEmpty) {
      const legacyText = [scene.description, scene.prompt].filter(Boolean).join(' ').trim()
      if (legacyText.length < 8 && !scene.location?.trim()) {
        return NextResponse.json({
          error: '场景描述不完整：至少需要地点与简要描述',
          fix: '先补全场景描述，或点「一键补全圣经」再生成，避免无效抽卡',
          bibleAssessment, bibleVersion,
        }, { status: 400 })
      }
      bibleWarnings.push('场景圣经为空，本次按旧场景描述生成；建议先一键补全圣经锁定锚点')
    } else if (!bibleAssessment.ready) {
      return NextResponse.json({
        error: `场景圣经未达标（完整度 ${bibleAssessment.score}）：缺 ${bibleAssessment.missing.join('、')}`,
        fix: '在场景卡补全圣经缺失字段，或点「一键补全圣经」，达标后再生成',
        bibleAssessment, bibleVersion,
      }, { status: 400 })
    }
    generationContext.enterWith({ dramaId: scene.dramaId })
    const drama = await (db.drama.findUnique as any)({
      where: { id: scene.dramaId },
      select: { style: true, styleTemplate: true, artStyle: true, colorScript: true },
    })

    // 提示词由圣经编译器分层编译；用户可编辑提示词作为 override 层追加。
    const compiledScene = compileScenePrompt({
      name: scene.location,
      bible,
      colorScript: parseColorScript(drama?.colorScript ?? '{}'),
      projectStyle: style || drama?.styleTemplate || drama?.artStyle || drama?.style || undefined,
      editablePrompt: prompt?.trim() || undefined,
    })
    const scenePrompt = compiledScene.prompt
    const negativePrompt = compiledScene.negativePrompt || getImageNegativePrompt('scene')
    const compiled = {
      coverage: compiledScene.coverage,
      missingLayers: compiledScene.missingLayers,
      layers: compiledScene.layers,
      ready: compiledScene.ready,
      ...(compiledScene.fix ? { fix: compiledScene.fix } : {}),
    }
    const parameters = getImageParameters('scene', quality)

    // 已锁定参考图作生成输入（edits）且优先于调用方临时参考图；未锁定不参与。
    const lockedReference = lockedReferenceImageOf(scene)
    const finalReferenceImages = mergeReferenceImages(lockedReference, referenceImages)
    let base64Image: string
    try {
      base64Image = await aiClient.generateImage(scenePrompt, negativePrompt, {
        width: parameters.width,
        height: parameters.height,
        quality: parameters.quality,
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
          sceneId,
          compiled, bibleVersion, bibleAssessment, warnings: bibleWarnings,
          referenceCount: finalReferenceImages.length, usedLockedReference: Boolean(lockedReference),
          message: '场景图生成中，请稍后查询',
        })
      }
      throw error
    }

    // Save image to file storage instead of base64 data URL
    const saveResult = await saveMediaFile(base64Image, {
      mimeType: 'image/png',
      category: 'scenes',
      dramaId: scene.dramaId,
      filename: `scene_${sceneId}_${Date.now()}`,
    })
    const imageUrl = saveResult.url

    // Save imageUrl to scene record
    const updatedScene = await db.scene.update({
      where: { id: sceneId },
      data: { imageUrl },
    })

    // Create a SceneImage record
    const sceneImage = await db.sceneImage.create({
      data: {
        sceneId,
        description: scenePrompt,
        imageUrl,
        timeOfDay: scene.timeOfDay || '',
        angle: 'wide',
        isSelected: false,
      },
    })

    // If no other image is selected for this scene, auto-select this one
    const selectedCount = await db.sceneImage.count({
      where: { sceneId, isSelected: true },
    })
    if (selectedCount === 0) {
      await db.sceneImage.update({
        where: { id: sceneImage.id },
        data: { isSelected: true },
      })
    }

    return NextResponse.json({
      scene: updatedScene,
      imageUrl,
      sceneImage,
      compiled, bibleVersion, bibleAssessment, warnings: bibleWarnings,
      referenceCount: finalReferenceImages.length, usedLockedReference: Boolean(lockedReference),
    })
    })
  } catch (error) {
    console.error('Failed to generate scene image:', error)
    const message = error instanceof Error ? error.message : String(error)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
