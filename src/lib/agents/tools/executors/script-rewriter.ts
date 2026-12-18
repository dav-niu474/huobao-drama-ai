import { db } from '@/lib/db'
import { ToolExecutor } from './shared'

// ============================================================

export const readEpisodeScript: ToolExecutor = async (_params, context) => {
  const episode = await db.episode.findUnique({
    where: { id: context.episodeId },
    select: {
      id: true,
      episodeNumber: true,
      title: true,
      rawContent: true,
      scriptContent: true,
      scriptStatus: true,
    },
  })
  if (!episode) {
    throw new Error(`Episode ${context.episodeId} not found`)
  }
  return {
    episodeId: episode.id,
    episodeNumber: episode.episodeNumber,
    title: episode.title,
    rawContent: episode.rawContent || '',
    scriptContent: episode.scriptContent || '',
    scriptStatus: episode.scriptStatus,
  }
}

export const saveScript: ToolExecutor = async (params, context) => {
  const scriptContent = params.scriptContent as string
  if (!scriptContent) {
    throw new Error('scriptContent is required')
  }
  await db.episode.update({
    where: { id: context.episodeId },
    data: {
      scriptContent,
      scriptStatus: 'completed',
    },
  })
  return { success: true, message: '剧本内容已保存' }
}

// ============================================================
