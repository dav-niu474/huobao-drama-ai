import { NextRequest, NextResponse } from 'next/server'
import { aiClient, userIdContext, generationContext } from '@/lib/ai-config'
import { requireAuth } from '@/lib/auth-helpers'
import { getGenerationProvider } from '@/lib/ai-config'
import {
  collectStoryboardReferences,
  collectCitedStoryboardReferences,
  buildEnhancedPrompt,
  buildConsistencyPrompt,
  collectCharacterReferences,
  collectSceneReferences,
  buildAssetRefs,
  type CollectedReferences,
} from '@/lib/reference-collector'
import { recordGenerationCost, calcImageCredits } from '@/lib/cost-tracker'
import { saveMediaFile } from '@/lib/file-storage'
import { buildImagePrompt, getImageNegativePrompt, getImageParameters, type ImagePurpose, type ImageQuality } from '@/lib/image-generation'
import { mergeReferenceImages } from '@/lib/reference-lock'
import { parseIdList } from '@/lib/storyboard-asset-refs'

// POST /api/ai/generate-image - AI Generate Image (multi-provider)
// Supports reference image injection for character/scene consistency
export async function POST(request: NextRequest) {
  const startTime = Date.now()
  let dramaId: string | undefined
  let providerName = ''
  let modelName = ''
  let imageSize = '1024x1024'

  try {
    const auth = await requireAuth()
    if (auth.error) return auth.error
    return await userIdContext.run(auth.userId, async () => {
    const {
      prompt,
      size,
      storyboardId,
      atmosphere,
      // Reference image injection parameters
      episodeId,
      dialogueChar,
      sceneLocation,
      // Direct reference for character/scene generation
      characterId,
      sceneId,
      shotType,
      cameraAngle,
      style,
      // Direct caller-supplied reference images (base64 strings or URLs).
      // Adapters that don't support reference images will silently ignore them;
      // the VolcEngine Seedream adapter will be enhanced to fully support
      // multi-reference input via `referenceList` in a future PR.
      referenceImages: callerReferenceImages,
      quality: requestedQuality,
    } = await request.json() as {
      prompt: string
      size?: string
      storyboardId?: string
      atmosphere?: string
      episodeId?: string
      dialogueChar?: string
      sceneLocation?: string
      characterId?: string
      sceneId?: string
      shotType?: string
      cameraAngle?: string
      style?: string
      referenceImages?: string[]
      quality?: ImageQuality
    }

    if (!prompt) {
      return NextResponse.json(
        { error: 'prompt is required' },
        { status: 400 }
      )
    }

    const quality: ImageQuality = requestedQuality === 'high' ? 'high' : 'standard'
    const purpose: ImagePurpose = storyboardId || episodeId ? 'storyboard' : characterId ? 'character_portrait' : sceneId ? 'scene' : 'storyboard'
    const imageParameters = getImageParameters(purpose, quality)
    imageSize = size || `${imageParameters.width}x${imageParameters.height}`

    // Resolve dramaId from storyboard/character/scene
    let dramaStyleTemplate = ''
    let citedAssets: { characterIds: string[]; sceneId: string | null; propIds: string[] } | null = null
    try {
      if (storyboardId) {
        const { db } = await import('@/lib/db')
        const sb = await (db.storyboard.findUnique as any)({
          where: { id: storyboardId },
          select: {
            characterIds: true, sceneId: true, propIds: true,
            episode: { select: { dramaId: true } },
          },
        })
        if (sb) {
          dramaId = sb.episode.dramaId
          citedAssets = {
            characterIds: parseIdList(sb.characterIds),
            sceneId: sb.sceneId || null,
            propIds: parseIdList(sb.propIds),
          }
        }
      } else if (characterId) {
        const { db } = await import('@/lib/db')
        const ch = await db.character.findUnique({ where: { id: characterId }, select: { dramaId: true } })
        if (ch) dramaId = ch.dramaId
      } else if (sceneId) {
        const { db } = await import('@/lib/db')
        const sc = await db.scene.findUnique({ where: { id: sceneId }, select: { dramaId: true } })
        if (sc) dramaId = sc.dramaId
      }
      // Fetch drama-level style template for consistency
      if (dramaId) {
        const { db } = await import('@/lib/db')
        const drama = await db.drama.findUnique({ where: { id: dramaId }, select: { styleTemplate: true } })
        dramaStyleTemplate = drama?.styleTemplate || ''
      }
      generationContext.enterWith({ episodeId, dramaId })
      // Resolve after context is set so episode/project locks apply (and cache).
      const provider = await getGenerationProvider('image', auth.userId)
      if (provider) { providerName = provider.provider; modelName = provider.model }
    } catch {
      // non-critical
    }

    // Collect reference images based on context
    let referenceImages: string[] = []
    let enhancedPrompt = prompt
    let collectedRefs: CollectedReferences | null = null

    const hasCitations = !!citedAssets && (
      citedAssets.characterIds.length > 0 || !!citedAssets.sceneId || citedAssets.propIds.length > 0
    )
    if (hasCitations && dramaId) {
      // 本镜已点选引用资产：只消费引用清单（锚点图作参考输入 + 圣经锚点文本注入），
      // 未引用资产绝不混入；仍只生成 1 张，成本与弹窗张数一致。
      const refs = await collectCitedStoryboardReferences({ dramaId, ...citedAssets! })
      collectedRefs = refs
      referenceImages = refs.allImageUrls
      enhancedPrompt = buildConsistencyPrompt(prompt, refs, dramaStyleTemplate)
    } else if (episodeId) {
      // Storyboard frame generation with episode context
      const refs = await collectStoryboardReferences(
        episodeId,
        dialogueChar,
        sceneLocation
      )
      collectedRefs = refs
      referenceImages = refs.allImageUrls

      // Use buildConsistencyPrompt when style locks are active (stronger consistency),
      // otherwise fall back to buildEnhancedPrompt (lighter touch)
      const hasStyleLocks = refs.characterImages.some(c => c.styleLock) || refs.sceneImages.some(s => s.styleLock)
      if (hasStyleLocks) {
        enhancedPrompt = buildConsistencyPrompt(prompt, refs, dramaStyleTemplate)
      } else if (storyboardId || atmosphere) {
        enhancedPrompt = buildEnhancedPrompt(prompt, refs)
      }
    } else if (characterId) {
      // Character portrait generation — use primary appearance as reference
      referenceImages = await collectCharacterReferences(characterId)
    } else if (sceneId) {
      // Scene image generation — use existing scene images as reference
      referenceImages = await collectSceneReferences(sceneId)
    }

    // Merge in caller-supplied reference images (deduplicated, preserves order).
    // This lets callers (e.g. an asset-extraction workflow) attach additional
    // references such as other character images for cross-character consistency.
    if (callerReferenceImages && Array.isArray(callerReferenceImages) && callerReferenceImages.length > 0) {
      const seen = new Set(referenceImages)
      for (const url of callerReferenceImages) {
        if (url && !seen.has(url)) {
          referenceImages.push(url)
          seen.add(url)
        }
      }
    }

    // Filter out invalid/empty URLs (accept data:, http, and file storage paths)
    referenceImages = mergeReferenceImages(referenceImages)

    // Generate image using multi-provider aiClient
    let base64Image: string
    enhancedPrompt = buildImagePrompt({ purpose, editablePrompt: enhancedPrompt, style, atmosphere, projectStyle: dramaStyleTemplate, shot: [shotType, cameraAngle].filter(Boolean).join(', ') || undefined })

    try {
      if (storyboardId || atmosphere || episodeId) {
        base64Image = await aiClient.generateImage(enhancedPrompt, getImageNegativePrompt('storyboard'), {
          width: imageParameters.width, height: imageParameters.height, quality: imageParameters.quality,
          referenceImages: referenceImages.length > 0 ? referenceImages : undefined,
        })
      } else if (characterId) {
        base64Image = await aiClient.generateImage(enhancedPrompt, getImageNegativePrompt('character_portrait'), {
          width: imageParameters.width, height: imageParameters.height, quality: imageParameters.quality,
          referenceImages: referenceImages.length > 0 ? referenceImages : undefined,
        })
      } else if (sceneId) {
        base64Image = await aiClient.generateImage(enhancedPrompt, getImageNegativePrompt('scene'), {
          width: imageParameters.width, height: imageParameters.height, quality: imageParameters.quality,
          referenceImages: referenceImages.length > 0 ? referenceImages : undefined,
        })
      } else {
        const negativePrompt = getImageNegativePrompt(purpose)
        base64Image = await aiClient.generateImage(enhancedPrompt, negativePrompt, {
          size: imageSize,
          quality: imageParameters.quality,
          referenceImages: referenceImages.length > 0 ? referenceImages : undefined,
        })
      }
    } catch (error: unknown) {
      // Handle async task — return taskId for client-side polling
      if (error instanceof Error && error.name === 'AsyncTaskError' && error.message.startsWith('ASYNC_TASK:')) {
        const taskId = error.message.replace('ASYNC_TASK:', '')
        const { db } = await import('@/lib/db')
        if (storyboardId && collectedRefs) {
          try {
            await (db.storyboard.update as any)({
              where: { id: storyboardId },
              data: { assetRefs: JSON.stringify(buildAssetRefs(collectedRefs)) },
            })
          } catch { /* non-blocking */ }
        }
        const generation = await db.imageGeneration.create({ data: { storyboardId: storyboardId || null, characterId: characterId || null, sceneId: sceneId || null, dramaId: dramaId || null, userId: auth.userId, prompt: enhancedPrompt, provider: providerName, model: modelName, size: imageSize, referenceImages: JSON.stringify(referenceImages), taskId, status: 'processing', submitState: 'submitted', attemptCount: 1, inputSnapshot: JSON.stringify({ provider: providerName, model: modelName, prompt: enhancedPrompt, size: imageSize, referenceImages, storyboardUpdatedAt: storyboardId ? (await db.storyboard.findUnique({ where: { id: storyboardId }, select: { updatedAt: true } }))?.updatedAt.toISOString() : null }) } })
        // Record cost for async task (partial — actual cost when poll completes)
        if (dramaId) {
          try {
            recordGenerationCost({
              dramaId,
              episodeId: episodeId || undefined,
              category: 'image',
              provider: providerName,
              model: modelName,
              credits: calcImageCredits(imageSize),
              generationMs: Date.now() - startTime,
              userId: auth.userId,
            })
          } catch { /* non-blocking */ }
        }
        return NextResponse.json({
          status: 'processing',
          taskId,
          generationId: generation.id,
          category: 'image',
          message: '图片生成中，请稍后查询',
        })
      }
      throw error
    }

    // Save image to file storage instead of base64 data URL
    const saveResult = await saveMediaFile(base64Image, {
      mimeType: 'image/png',
      category: characterId ? 'characters' : sceneId ? 'scenes' : 'storyboards',
      dramaId,
      filename: `img_${Date.now()}`,
    })
    const imageUrl = saveResult.url

    // 记录本次分镜图引用的角色/场景圣经版本，圣经更新后可判 stale 提示重生成
    if (storyboardId && collectedRefs) {
      try {
        const { db } = await import('@/lib/db')
        await (db.storyboard.update as any)({
          where: { id: storyboardId },
          data: { assetRefs: JSON.stringify(buildAssetRefs(collectedRefs)) },
        })
      } catch { /* non-blocking */ }
    }

    // Record cost for successful sync generation
    if (dramaId) {
      try {
        recordGenerationCost({
          dramaId,
          episodeId: episodeId || undefined,
          category: 'image',
          provider: providerName,
          model: modelName,
          credits: calcImageCredits(imageSize),
          generationMs: Date.now() - startTime,
          userId: auth.userId,
        })
      } catch { /* non-blocking */ }
    }

    return NextResponse.json({
      imageUrl,
      prompt: enhancedPrompt,
      referenceCount: referenceImages.length,
      citedAssetCount: collectedRefs
        ? collectedRefs.characterImages.length + collectedRefs.sceneImages.length + (collectedRefs.propImages ?? []).length
        : 0,
    })
    })
  } catch (error) {
    console.error('Failed to generate image:', error)
    const message = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json(
      { error: message },
      { status: 500 }
    )
  }
}
