import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { aiClient, userIdContext, generationContext } from '@/lib/ai-config'
import { requireAuth } from '@/lib/auth-helpers'
import { saveMediaFile } from '@/lib/file-storage'
import { buildImagePrompt, checkGeneratedImageQuality, getImageNegativePrompt, getImageParameters, type ImageQuality } from '@/lib/image-generation'
import { lockedReferenceImageOf, mergeReferenceImages } from '@/lib/reference-lock'

// POST /api/ai/generate-character-image - AI Generate Character Portrait
// Returns a data URL (data:image/png;base64,...) for Vercel compatibility
// Updated: supports referenceImages, creates/updates CharacterAppearance, uses AI Vision
// Also supports `referenceImageUrls` (URLs of OTHER characters in the cast)
// for cross-character visual consistency, inspired by Toonflow's referenceList pattern.
export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth()
    if (auth.error) return auth.error
    return await userIdContext.run(auth.userId, async () => {
    const { characterId, style, prompt, quality: requestedQuality, referenceImages, referenceImageUrls, useCastReferences, purpose: requestedPurpose } = await request.json() as {
      characterId: string
      style?: string
      prompt?: string
      quality?: ImageQuality
      referenceImages?: string[]
      // URLs of OTHER characters' images (cast references) — used as
      // additional references for cross-character visual consistency.
      referenceImageUrls?: string[]
      // When true, auto-fetch primary images of OTHER characters in the
      // same drama and append them to the reference list.
      useCastReferences?: boolean
      purpose?: string
    }
    const isHdHeadshot = requestedPurpose === 'hd_headshot'
    const quality: ImageQuality = requestedQuality === 'high' ? 'high' : 'standard'

    if (!characterId) {
      return NextResponse.json(
        { error: 'characterId is required' },
        { status: 400 }
      )
    }

    // Get character
    const character = await db.character.findUnique({
      where: { id: characterId },
    })

    if (!character) {
      return NextResponse.json({ error: 'Character not found' }, { status: 404 })
    }
    generationContext.enterWith({ dramaId: character.dramaId })
    // 高清头像以设定图为唯一参考，保证同一张脸
    const sheetReference = isHdHeadshot ? (character as any).sheetImageUrl : null

    // Build description from character appearance
    const appearanceDesc =
      character.appearance || `${character.name}, ${character.gender}`
    const description = [
      appearanceDesc,
      character.personality ? `Personality: ${character.personality}` : '',
    ]
      .filter(Boolean)
      .join('. ')

    // Assemble the final reference image list:
    //   1. Caller-supplied `referenceImages` (typically base64 / data URLs)
    //   2. Caller-supplied `referenceImageUrls` (URLs of other characters)
    //   3. Auto-fetched cast references from the same drama (if useCastReferences=true)
    // The deduplication is done via a Set to avoid passing the same image twice.
    const collectedReferenceImages: string[] = []
    const seen = new Set<string>()

    const pushRef = (url: string | undefined | null) => {
      if (!url || !url.trim()) return
      if (seen.has(url)) return
      seen.add(url)
      collectedReferenceImages.push(url)
    }

    if (referenceImages && Array.isArray(referenceImages)) {
      referenceImages.forEach(pushRef)
    }

    if (referenceImageUrls && Array.isArray(referenceImageUrls)) {
      referenceImageUrls.forEach(pushRef)
    }

    // Auto-fetch other characters' primary images for cast consistency.
    // Cap at 4 additional references to avoid bloating the request payload.
    if (useCastReferences) {
      try {
        const castChars = await db.character.findMany({
          where: {
            dramaId: character.dramaId,
            id: { not: characterId },
            OR: [
              { imageUrl: { not: null } },
              { lockedReferenceImage: { not: null } },
            ],
          },
          select: { imageUrl: true, lockedReferenceImage: true, styleLock: true },
          take: 8,
        })
        for (const c of castChars) {
          const refUrl = c.styleLock && c.lockedReferenceImage
            ? c.lockedReferenceImage
            : c.imageUrl
          pushRef(refUrl)
          if (collectedReferenceImages.length >= 5) break
        }
      } catch {
        // non-critical: cast-reference fetching is best-effort
      }
    }

    // 本人已锁定参考图作生成输入且优先；高清头像以设定图为锚、锁定参考图为辅，
    // 无设定图时锁定参考图兜底（此前两者都会被丢掉，只剩调用方临时参考图）。
    const lockedReference = lockedReferenceImageOf(character)
    const finalReferenceImages = isHdHeadshot
      ? mergeReferenceImages(sheetReference, lockedReference)
      : mergeReferenceImages(lockedReference, collectedReferenceImages)

    // Generate character portrait — use generateImage directly if referenceImages are provided,
    // otherwise use the convenience method
    let base64Image: string
    let imagePrompt: string

    try {
      {
        const styleTag = style || 'cinematic'
        imagePrompt = buildImagePrompt({ purpose: 'character_portrait', subject: character.name, description: `${appearanceDesc}. ${character.personality ? `Personality: ${character.personality}.` : ''}`, style: styleTag, anchors: { face: appearanceDesc, clothing: appearanceDesc }, editablePrompt: prompt?.trim() || undefined })
        const negativePrompt = getImageNegativePrompt('character_portrait')
        const parameters = getImageParameters('character_portrait', quality)
        base64Image = await aiClient.generateImage(imagePrompt, negativePrompt, {
          width: parameters.width,
          height: parameters.height,
          quality: parameters.quality,
          referenceImages: finalReferenceImages.length ? finalReferenceImages : undefined,
        })
      }
    } catch (error: unknown) {
      // Handle async task — return taskId for client-side polling
      if (error instanceof Error && error.name === 'AsyncTaskError' && error.message.startsWith('ASYNC_TASK:')) {
        const taskId = error.message.replace('ASYNC_TASK:', '')
        return NextResponse.json({
          status: 'processing',
          taskId,
          category: 'image',
          characterId,
          message: '角色头像生成中，请稍后查询',
        })
      }
      throw error
    }

    // Save image to file storage instead of base64 data URL
    const imageParameters = getImageParameters('character_portrait', quality)
    const qualityCheck = checkGeneratedImageQuality(base64Image, { targetRatio: imageParameters.width / imageParameters.height })
    const saveResult = await saveMediaFile(base64Image, {
      mimeType: 'image/png',
      category: 'characters',
      dramaId: character.dramaId,
      filename: `char_${characterId}_${Date.now()}`,
    })
    const imageUrl = saveResult.url

    // Use AI Vision to extract a text description from the generated image
    let visionDescription = ''
    if (!isHdHeadshot) try {
      visionDescription = await aiClient.chat(
        '请描述这个角色形象的外貌特征，包括发型、发色、肤色、五官、服装、配饰等细节。用简洁的中文描述，不超过200字。',
        '你是一个专业的角色设计描述专家，擅长从图片中提取角色的外观特征描述。',
        { max_tokens: 500, temperature: 0.3 }
      )
    } catch (visionError) {
      console.error('AI Vision description extraction failed (non-fatal):', visionError)
    }

    // Save imageUrl to character record
    const updatedCharacter = isHdHeadshot && (character as any).sheetImageUrl
      ? character
      : await db.character.update({ where: { id: characterId }, data: { imageUrl, imagePrompt } })

    // Create or update CharacterAppearance record
    // Check if primary appearance already exists
    const existingPrimary = await db.characterAppearance.findFirst({
      where: { characterId, appearanceIndex: 0 },
    })

    let appearance
    if (existingPrimary) {
      // Append new image to existing appearance
      const existingUrls: string[] = JSON.parse(existingPrimary.imageUrls)
      existingUrls.push(imageUrl)
      appearance = await db.characterAppearance.update({
        where: { id: existingPrimary.id },
        data: {
          imageUrl,
          imageUrls: JSON.stringify(existingUrls),
          selectedIndex: existingUrls.length - 1,
          previousImageUrl: existingPrimary.imageUrl,
          imagePrompt,
          description: visionDescription || existingPrimary.description,
        },
      })
    } else {
      // Create new primary appearance
      appearance = await db.characterAppearance.create({
        data: {
          characterId,
          appearanceIndex: 0,
          label: '主形象',
          description: visionDescription || appearanceDesc,
          imagePrompt,
          imageUrl,
          imageUrls: JSON.stringify([imageUrl]),
          selectedIndex: 0,
        },
      })
    }

    await (db as any).characterImageVersion.updateMany({
      where: { characterId, purpose: isHdHeadshot ? 'hd_headshot' : 'portrait', isSelected: true },
      data: { isSelected: false },
    })
    await (db as any).characterImageVersion.create({
      data: {
        characterId,
        purpose: isHdHeadshot ? 'hd_headshot' : 'portrait',
        imageUrl,
        prompt: imagePrompt,
        size: `${imageParameters.width}x${imageParameters.height}`,
        referenceImages: JSON.stringify(finalReferenceImages),
        isSelected: true,
      },
    })

    return NextResponse.json({
      character: updatedCharacter,
      imageUrl,
      appearance: {
        ...appearance,
        imageUrls: JSON.parse(appearance.imageUrls),
      },
      visionDescription,
      referenceCount: finalReferenceImages.length,
      usedLockedReference: Boolean(lockedReference && finalReferenceImages.includes(lockedReference)),
      qualityWarnings: qualityCheck.warnings,
    })
    })
  } catch (error) {
    console.error('Failed to generate character image:', error)
    const message = error instanceof Error ? error.message : String(error)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
