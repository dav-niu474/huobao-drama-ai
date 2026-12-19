import { randomUUID } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { aiClient, generationContext, userIdContext, getGenerationProvider } from '@/lib/ai-config'
import { requireAuth } from '@/lib/auth-helpers'
import { saveMediaFile } from '@/lib/file-storage'
import { buildCharacterImageAnchors, buildImagePrompt, getImageNegativePrompt, getImageParameters, type ImageQuality } from '@/lib/image-generation'
import { calcImageCredits, recordGenerationCost } from '@/lib/cost-tracker'
import { lockedReferenceImageOf, mergeReferenceImages } from '@/lib/reference-lock'

type CandidateRequest = {
  characterId?: string
  count?: number
  style?: string
  prompt?: string
  quality?: ImageQuality
  referenceImages?: string[]
}

function asyncTaskId(error: unknown): string | null {
  if (error instanceof Error && error.name === 'AsyncTaskError' && error.message.startsWith('ASYNC_TASK:')) {
    return error.message.slice('ASYNC_TASK:'.length)
  }
  return null
}

/** 设定图候选：默认 1 张，用户明确选 2-4 才多生成；第一张为选中锚点。 */
export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth()
    if (auth.error) return auth.error
    return await userIdContext.run(auth.userId, async () => {
      const body = await request.json() as CandidateRequest
      const quality: ImageQuality = body.quality === 'high' ? 'high' : 'standard'
      if (!body.characterId) return NextResponse.json({ error: 'characterId is required' }, { status: 400 })
      const count = body.count ?? 1
      if (!Number.isInteger(count) || count < 1 || count > 4) {
        return NextResponse.json({ error: 'count must be an integer from 1 to 4' }, { status: 400 })
      }

      const character = await db.character.findUnique({
        where: { id: body.characterId },
        include: { drama: { select: { userId: true, styleTemplate: true } } },
      })
      if (!character) return NextResponse.json({ error: 'Character not found' }, { status: 404 })
      if (character.drama.userId && character.drama.userId !== auth.userId) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      }

      generationContext.enterWith({ dramaId: character.dramaId })
      const appearance = character.appearance || `${character.name}, ${character.gender}`
      const anchors = buildCharacterImageAnchors(appearance, character.visualFingerprint)
      const prompt = buildImagePrompt({
        purpose: 'character_sheet',
        subject: character.name,
        description: [appearance, character.personality ? `Personality: ${character.personality}` : '', character.age ? `Age: ${character.age}` : ''].filter(Boolean).join('. '),
        anchors,
        style: body.style || 'cinematic',
        projectStyle: character.drama.styleTemplate || undefined,
        editablePrompt: body.prompt,
      })
      const negativePrompt = getImageNegativePrompt('character_sheet')
      const parameters = getImageParameters('character_sheet', quality)
      const size = `${parameters.width}x${parameters.height}`
      const references = mergeReferenceImages(lockedReferenceImageOf(character), body.referenceImages)
      const generationGroup = randomUUID()
      let providerName = ''
      let modelName = ''
      const provider = await getGenerationProvider('image', auth.userId).catch(() => null)
      if (provider) { providerName = provider.provider; modelName = provider.model }

      const generated: Array<{ candidateIndex: number; imageUrl: string }> = []
      const failures: Array<{ candidateIndex: number; error: string }> = []
      const tasks: Array<{ candidateIndex: number; taskId: string; generationId: string }> = []
      const startedAt = Date.now()

      for (let candidateIndex = 0; candidateIndex < count; candidateIndex++) {
        try {
          const image = await aiClient.generateImage(prompt, negativePrompt, {
            width: parameters.width,
            height: parameters.height,
            quality: parameters.quality,
            referenceImages: references.length ? references : undefined,
          })
          const saved = await saveMediaFile(image, {
            mimeType: 'image/png',
            category: 'characters',
            dramaId: character.dramaId,
            filename: `char_candidate_${character.id}_${generationGroup}_${candidateIndex}`,
          })
          generated.push({ candidateIndex, imageUrl: saved.url })
          recordGenerationCost({ dramaId: character.dramaId, category: 'image', provider: providerName, model: modelName, credits: calcImageCredits(size), generationMs: Date.now() - startedAt, userId: auth.userId })
        } catch (error) {
          const taskId = asyncTaskId(error)
          if (taskId) {
            const generation = await db.imageGeneration.create({
              data: {
                characterId: character.id, dramaId: character.dramaId, userId: auth.userId,
                prompt, provider: providerName, model: modelName, size,
                referenceImages: JSON.stringify(references), taskId, status: 'processing',
                submitState: 'submitted', attemptCount: 1, frameType: 'character_sheet',
                inputSnapshot: JSON.stringify({ purpose: 'character_candidate', generationGroup, candidateIndex, characterId: character.id, prompt, size, referenceImages: references }),
              },
            })
            tasks.push({ candidateIndex, taskId, generationId: generation.id })
            recordGenerationCost({ dramaId: character.dramaId, category: 'image', provider: providerName, model: modelName, credits: calcImageCredits(size), generationMs: Date.now() - startedAt, userId: auth.userId })
          } else {
            failures.push({ candidateIndex, error: error instanceof Error ? error.message : String(error) })
          }
        }
      }

      if (!generated.length && !tasks.length) {
        return NextResponse.json({ error: failures[0]?.error || 'Image generation failed', failures }, { status: 500 })
      }

      const selected = generated[0]
      const versions: Array<{ candidate: { candidateIndex: number; imageUrl: string }; versionId: string }> = []
      if (generated.length) {
        await (db as any).characterImageVersion.updateMany({
          where: { characterId: character.id, purpose: 'character_sheet', isSelected: true },
          data: { isSelected: false },
        })
        for (const candidate of generated) {
          const version = await (db as any).characterImageVersion.create({
            data: {
            characterId: character.id,
            purpose: 'character_sheet',
            imageUrl: candidate.imageUrl,
            prompt,
            size,
            referenceImages: JSON.stringify(references),
            generationGroup,
            candidateIndex: candidate.candidateIndex,
            isSelected: candidate === selected,
            },
          })
          versions.push({ candidate, versionId: version.id })
        }
        if (selected) {
          await db.character.update({ where: { id: character.id }, data: { imageUrl: selected.imageUrl, sheetImageUrl: selected.imageUrl, imagePrompt: prompt } })
        }
      }

      return NextResponse.json({
        status: tasks.length ? 'processing' : 'completed',
        generationGroup,
        characterId: character.id,
        count,
        prompt,
        size,
        referenceCount: references.length,
        candidates: generated.map((candidate) => ({ ...candidate, versionId: versions.find((entry) => entry.candidate === candidate)?.versionId, selected: candidate === selected })),
        tasks,
        failures,
      })
    })
  } catch (error) {
    console.error('Failed to generate character candidates:', error)
    return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status: 500 })
  }
}
