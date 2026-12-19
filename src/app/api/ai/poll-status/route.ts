import { NextRequest, NextResponse } from 'next/server'
import { getProviderForUserSelection } from '@/lib/ai-config'
import { requireAuth } from '@/lib/auth-helpers'
import { saveMediaFile } from '@/lib/file-storage'
import { db } from '@/lib/db'

async function persistCharacterCandidate(generation: any, imageUrl: string) {
  if (!generation || !('characterId' in generation) || !generation.characterId || !generation.inputSnapshot) return
  let snapshot: any
  try { snapshot = JSON.parse(generation.inputSnapshot) } catch { return }
  if (snapshot?.purpose !== 'character_candidate') return

  const selectedCount = await (db as any).characterImageVersion.count({
    where: { characterId: generation.characterId, purpose: 'portrait', isSelected: true },
  })
  const selected = selectedCount === 0
  await (db as any).characterImageVersion.create({
    data: {
      characterId: generation.characterId,
      purpose: 'portrait',
      imageUrl,
      prompt: snapshot.prompt || generation.prompt,
      size: snapshot.size || generation.size,
      referenceImages: JSON.stringify(snapshot.referenceImages || []),
      generationGroup: snapshot.generationGroup || null,
      candidateIndex: Number.isInteger(snapshot.candidateIndex) ? snapshot.candidateIndex : 0,
      isSelected: selected,
    },
  })
  if (selected) {
    await db.character.update({
      where: { id: generation.characterId },
      data: { imageUrl, imagePrompt: snapshot.prompt || generation.prompt },
    })
  }
}

// POST /api/ai/poll-status - Check the status of an async AI generation task
// Used by the client to poll for results when the API returns { status: 'processing', taskId }
// v0.7: Saves polled image data to file storage instead of returning base64
export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth()
    if (auth.error) return auth.error

    const body = await request.json()
    const { category, taskId, dramaId } = body

    if (!category || !taskId) {
      return NextResponse.json({ error: 'Missing category or taskId' }, { status: 400 })
    }

    const generation = category === 'image'
      ? await db.imageGeneration.findFirst({ where: { taskId } })
      : category === 'video'
        ? await db.videoGeneration.findFirst({ where: { taskId } })
        : null
    const provider = generation?.provider
      ? await getProviderForUserSelection(category, { provider: generation.provider, model: generation.model }, auth.userId)
      : null
    if (!provider) return NextResponse.json({ error: '提交任务的供应商已失效，请检查设置中的供应商和 API Key' }, { status: 409 })
    const state = generation ? { generationId: generation.id, attemptCount: generation.attemptCount, submitState: generation.submitState, adoptState: generation.adoptState } : {}

    if (category === 'image') {
      const { getImageAdapter } = await import('@/lib/adapters/image')
      const adapter = getImageAdapter(provider.provider)
      const config = { baseUrl: provider.baseUrl, apiKey: provider.apiKey, model: provider.model }
      const pollReq = adapter.buildPollRequest(config, taskId)
      if (!pollReq) {
        return NextResponse.json({ status: 'unsupported', error: '该供应商不支持轮询' }, { status: 400 })
      }
      const pollRes = await fetch(pollReq.url, { method: pollReq.method, headers: pollReq.headers })
      const pollData = await pollRes.json()
      const pollParsed = adapter.parsePollResponse(pollData)
      const imageGeneration = generation && 'characterId' in generation ? generation : null

      if (pollParsed.status === 'completed') {
        if (pollParsed.imageUrl) {
          // Download image from provider URL and save to file storage
          const imgRes = await fetch(pollParsed.imageUrl)
          const buffer = Buffer.from(await imgRes.arrayBuffer())
          const saveResult = await saveMediaFile(buffer, {
            mimeType: 'image/png',
            category: imageGeneration?.characterId ? 'characters' : 'storyboards',
            dramaId: generation?.dramaId || dramaId,
            filename: `async_img_${Date.now()}`,
          })
          const imageUrl = saveResult.url
          if (generation) {
            await db.imageGeneration.update({ where: { id: generation.id }, data: { imageUrl, status: 'completed', adoptState: 'pending' } })
            await persistCharacterCandidate(generation, imageUrl)
            if (generation.storyboardId) {
              const snapshot = generation.inputSnapshot ? JSON.parse(generation.inputSnapshot) : {}
              const expected = snapshot.storyboardUpdatedAt ? new Date(snapshot.storyboardUpdatedAt) : null
              const adopted = expected ? await db.storyboard.updateMany({ where: { id: generation.storyboardId, updatedAt: expected }, data: { firstFrameUrl: imageUrl } }) : { count: 0 }
              const adoptState = adopted.count ? 'published' : 'conflicted'
              await db.imageGeneration.update({ where: { id: generation.id }, data: { adoptState } })
              return NextResponse.json({ status: 'completed', imageUrl, ...state, adoptState })
            }
          }
          return NextResponse.json({ status: 'completed', imageUrl, ...state })
        }
        if (pollParsed.imageBase64) {
          // Save base64 to file storage
          const saveResult = await saveMediaFile(pollParsed.imageBase64, {
            mimeType: 'image/png',
            category: imageGeneration?.characterId ? 'characters' : 'storyboards',
            dramaId: generation?.dramaId || dramaId,
            filename: `async_img_${Date.now()}`,
          })
          const imageUrl = saveResult.url
          if (generation) {
            await db.imageGeneration.update({ where: { id: generation.id }, data: { imageUrl, status: 'completed' } })
            await persistCharacterCandidate(generation, imageUrl)
          }
          return NextResponse.json({ status: 'completed', imageUrl, ...state })
        }
        return NextResponse.json({ status: 'completed', error: 'No image data' })
      }
      if (generation && pollParsed.status === 'failed') await db.imageGeneration.update({ where: { id: generation.id }, data: { status: 'failed', errorMsg: pollParsed.error } })
      return NextResponse.json({ status: pollParsed.status, error: pollParsed.error, ...state })
    }

    if (category === 'video') {
      const { getVideoAdapter } = await import('@/lib/adapters/video')
      const adapter = getVideoAdapter(provider.provider)
      const config = { baseUrl: provider.baseUrl, apiKey: provider.apiKey, model: provider.model }
      const pollReq = adapter.buildPollRequest(config, taskId)
      if (!pollReq) {
        return NextResponse.json({ status: 'unsupported', error: '该供应商不支持轮询' }, { status: 400 })
      }
      const pollRes = await fetch(pollReq.url, { method: pollReq.method, headers: pollReq.headers })
      const pollData = await pollRes.json()
      const pollParsed = adapter.parsePollResponse(pollData)

      if (pollParsed.status === 'completed') {
        if (!pollParsed.videoUrl) {
          return NextResponse.json({ status: 'completed', error: 'No video data' })
        }
        // Persist the provider's temporary URL into file storage so the URL
        // stays servable after the provider expires it. The client (or the
        // batch pipeline) writes the returned URL back to storyboard.videoUrl.
        let videoUrl = pollParsed.videoUrl
        try {
          const videoRes = await fetch(pollParsed.videoUrl)
          if (!videoRes.ok) throw new Error(`provider fetch ${videoRes.status}`)
          const buffer = Buffer.from(await videoRes.arrayBuffer())
          const saveResult = await saveMediaFile(buffer, {
            mimeType: 'video/mp4',
            category: 'storyboards',
            dramaId,
            filename: `async_video_${Date.now()}`,
          })
          videoUrl = saveResult.url
        } catch (err) {
          // Persist failed — fall back to the provider URL rather than failing
          // the whole task (client can still try again later)
          console.warn('[poll-status] Failed to persist async video:', err)
        }
        let adoptState = generation?.adoptState
        if (generation) {
          await db.videoGeneration.update({ where: { id: generation.id }, data: { videoUrl, status: 'completed' } })
          if (generation.storyboardId) {
            const snapshot = generation.inputSnapshot ? JSON.parse(generation.inputSnapshot) : {}
            const expected = snapshot.storyboardUpdatedAt ? new Date(snapshot.storyboardUpdatedAt) : null
            const adopted = expected ? await db.storyboard.updateMany({ where: { id: generation.storyboardId, updatedAt: expected }, data: { videoUrl } }) : { count: 0 }
            adoptState = adopted.count ? 'published' : 'conflicted'
            await db.videoGeneration.update({ where: { id: generation.id }, data: { adoptState } })
          }
        }
        return NextResponse.json({ status: 'completed', videoUrl, ...state, adoptState })
      }
      if (generation && pollParsed.status === 'failed') await db.videoGeneration.update({ where: { id: generation.id }, data: { status: 'failed', errorMsg: pollParsed.error } })
      return NextResponse.json({ status: pollParsed.status, error: pollParsed.error, ...state })
    }

    return NextResponse.json({ error: 'Unsupported category' }, { status: 400 })
  } catch (error) {
    return NextResponse.json({ error: String(error) }, { status: 500 })
  }
}
