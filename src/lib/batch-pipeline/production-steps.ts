import { db } from '@/lib/db'

type InternalApi = (
  dramaId: string,
  path: string,
  body?: unknown
) => Promise<Record<string, unknown>>

export async function executeCharacterImages(
  episode: { id: string },
  dramaId: string,
  internalApi: InternalApi
): Promise<void> {
  // Get characters without images
  const characters = await db.character.findMany({
    where: { dramaId, sheetImageUrl: null },
  })
  if (characters.length === 0) return

  // Generate character images one by one
  for (const char of characters) {
    try {
      await internalApi(dramaId, '/api/ai/generate-character-sheet', {
        characterId: char.id,
      })
    } catch (err) {
      console.warn(`[BatchPipeline] Character image failed for ${char.name}:`, err)
      throw err
    }
  }
}

export async function executeSceneImages(
  episode: { id: string },
  dramaId: string,
  internalApi: InternalApi
): Promise<void> {
  // Get scenes without images
  const scenes = await db.scene.findMany({
    where: { dramaId, imageUrl: null },
  })
  if (scenes.length === 0) return

  for (const scene of scenes) {
    try {
      await internalApi(dramaId, '/api/ai/generate-scene-image', {
        sceneId: scene.id,
      })
    } catch (err) {
      console.warn(`[BatchPipeline] Scene image failed for ${scene.location}:`, err)
      throw err
    }
  }
}

export async function executeDubbing(
  episode: { id: string },
  dramaId: string,
  internalApi: InternalApi
): Promise<void> {
  // Get storyboards with dialogue but no TTS audio
  const storyboards = await db.storyboard.findMany({
    where: { episodeId: episode.id, dialogue: { not: null } },
  })
  const withoutTts = storyboards.filter((s) => !s.ttsAudioUrl)
  if (withoutTts.length === 0) return

  // Generate TTS for each storyboard with dialogue
  for (const sb of withoutTts) {
    try {
      await internalApi(dramaId, '/api/ai/generate-tts', {
        storyboardId: sb.id,
        text: sb.dialogue || undefined,
      })
    } catch (err) {
      console.warn(`[BatchPipeline] TTS failed for shot ${sb.shotNumber}:`, err)
      throw err
    }
  }
}

export async function executeShotFrames(
  episode: { id: string },
  dramaId: string,
  internalApi: InternalApi
): Promise<void> {
  // Get storyboards without first frame images
  const storyboards = await db.storyboard.findMany({
    where: { episodeId: episode.id, imagePrompt: { not: null } },
  })
  const withoutFrames = storyboards.filter((s) => !s.firstFrameUrl)
  if (withoutFrames.length === 0) return

  // Generate images for each storyboard
  for (const sb of withoutFrames) {
    try {
      const data = await internalApi(dramaId, '/api/ai/generate-image', {
        prompt: sb.imagePrompt,
        size: '1024x576',
        episodeId: episode.id,
        storyboardId: sb.id,
        dialogueChar: sb.dialogueChar || undefined,
      })

      if (data.imageUrl) {
        await db.storyboard.update({
          where: { id: sb.id },
          data: { firstFrameUrl: data.imageUrl as string },
        })
      }
    } catch (err) {
      console.warn(`[BatchPipeline] Shot frame failed for shot ${sb.shotNumber}:`, err)
      throw err
    }
  }
}

export async function executeVideos(
  episode: { id: string },
  dramaId: string,
  internalApi: InternalApi
): Promise<void> {
  // Get storyboards without videos
  const storyboards = await db.storyboard.findMany({
    where: { episodeId: episode.id },
  })
  const withoutVideos = storyboards.filter((s) => !s.videoUrl)
  if (withoutVideos.length === 0) return

  // Generate videos for each storyboard
  for (const sb of withoutVideos) {
    try {
      const data = await internalApi(dramaId, '/api/ai/generate-video', {
        storyboardId: sb.id,
        prompt: sb.videoPrompt || undefined,
        firstFrameUrl: sb.firstFrameUrl || undefined,
      })

      // Async providers return { status: 'processing', taskId } — poll until
      // completion, then persist the resulting videoUrl. Without this the
      // batch pipeline marked async video tasks as done while nothing was
      // ever written to the storyboard.
      if (data.status === 'processing' && typeof data.taskId === 'string' && data.taskId) {
        const videoUrl = await pollAsyncVideo(dramaId, data.taskId, internalApi)
        if (videoUrl) {
          await db.storyboard.update({
            where: { id: sb.id },
            data: { videoUrl },
          })
        }
      }
    } catch (err) {
      console.warn(`[BatchPipeline] Video failed for shot ${sb.shotNumber}:`, err)
      throw err
    }
  }
}

/**
 * Poll an async video generation task until completion.
 * Returns the persisted video URL (file-storage path), or null on timeout.
 */
async function pollAsyncVideo(
  dramaId: string,
  taskId: string,
  internalApi: InternalApi,
  intervalMs = 10000,
  maxPolls = 60
): Promise<string | null> {
  for (let i = 0; i < maxPolls; i++) {
    await new Promise((r) => setTimeout(r, intervalMs))
    try {
      const res = await internalApi(dramaId, '/api/ai/poll-status', {
        category: 'video',
        taskId,
        dramaId,
      })
      if (res.status === 'completed') {
        return typeof res.videoUrl === 'string' ? res.videoUrl : null
      }
      if (res.status === 'failed' || res.status === 'unsupported') {
        throw new Error(String(res.error || '视频生成失败'))
      }
    } catch (err) {
      if (i === maxPolls - 1) throw err
    }
  }
  return null
}

export async function executeCompose(
  episode: { id: string },
  dramaId: string,
  internalApi: InternalApi
): Promise<void> {
  // Get storyboards with video but without composed output
  const storyboards = await db.storyboard.findMany({
    where: { episodeId: episode.id, videoUrl: { not: null } },
  })
  const withoutCompose = storyboards.filter((s) => !s.composedUrl)
  if (withoutCompose.length === 0) return

  // Compose each storyboard (video + audio + subtitles)
  for (const sb of withoutCompose) {
    try {
      await internalApi(dramaId, `/api/episodes/${episode.id}/compose`, {
        storyboardId: sb.id,
      })
    } catch (err) {
      console.warn(`[BatchPipeline] Compose failed for shot ${sb.shotNumber}:`, err)
      throw err
    }
  }
}

export async function executeMerge(
  episode: { id: string },
  dramaId: string,
  internalApi: InternalApi
): Promise<void> {
  // Check if already merged
  const ep = await db.episode.findUnique({ where: { id: episode.id } })
  if (ep?.videoUrl) return

  // Try to merge
  try {
    await internalApi(dramaId, `/api/episodes/${episode.id}/merge`)
  } catch (err) {
    console.warn(`[BatchPipeline] Merge failed for episode ${episode.id}:`, err)
    throw err
  }
}

