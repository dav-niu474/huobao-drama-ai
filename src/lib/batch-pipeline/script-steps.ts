import { db } from '@/lib/db'
import { executeAgent } from '@/lib/agents/factory'
import { generateEpisodeScript } from '@/lib/script-generation'

export async function executeRawContent(
  episode: { id: string; rawContent: string | null; globalAssetsImported: boolean; sourceChapterIds: string | null },
  dramaId: string
): Promise<void> {
  // Check if rawContent is already filled
  if (episode.rawContent?.trim()) return

  // Step 1: Import global assets if not already done
  if (!episode.globalAssetsImported) {
    try {
      // Import global assets — this also fills rawContent from novel if possible
      const ep = await db.episode.findUnique({ where: { id: episode.id } })
      if (ep && !ep.globalAssetsImported) {
        await db.episode.update({
          where: { id: episode.id },
          data: { globalAssetsImported: true },
        })
      }
    } catch (err) {
      console.warn(`[BatchPipeline] Import global assets failed:`, err)
    }
  }

  // Step 2: If still no rawContent, try to fill from novel chapters
  const ep = await db.episode.findUnique({ where: { id: episode.id } })
  if (ep?.rawContent?.trim()) return

  if (ep?.sourceChapterIds) {
    try {
      let chapterIds: number[] = []
      try {
        chapterIds = JSON.parse(ep.sourceChapterIds)
      } catch { chapterIds = [] }

      if (chapterIds.length > 0) {
        const novel = await db.novel.findUnique({ where: { dramaId } })
        if (novel) {
          let chapters: Array<{ index: number; title: string; content: string }> = []
          try {
            chapters = JSON.parse(novel.chapters)
          } catch { chapters = [] }

          const selected = chapters.filter((ch) => chapterIds.includes(ch.index))
          if (selected.length > 0) {
            const rawContent = selected
              .map((ch) => `## ${ch.title}\n\n${ch.content}`)
              .join('\n\n---\n\n')

            await db.episode.update({
              where: { id: episode.id },
              data: { rawContent },
            })
          }
        }
      }
    } catch (err) {
      console.warn(`[BatchPipeline] Fill rawContent from novel failed:`, err)
    }
  }

  // If still no rawContent, mark as skipped (we can't proceed without it)
  const finalEp = await db.episode.findUnique({ where: { id: episode.id } })
  if (!finalEp?.rawContent?.trim()) {
    console.warn(`[BatchPipeline] Episode ${episode.id} has no rawContent — skipping script steps`)
  }
}

export async function executeScriptRewrite(
  episode: { id: string; rawContent: string | null },
  dramaId: string
): Promise<void> {
  // Check if already done
  const ep = await db.episode.findUnique({ where: { id: episode.id } })
  if (ep?.scriptContent?.trim()) return

  // Need rawContent first
  if (!ep?.rawContent?.trim()) {
    console.warn(`[BatchPipeline] Skipping script rewrite — no rawContent`)
    return
  }

  // ── 优先使用统一的 Toonflow 剧本生成（与单集工作台同一实现，保证格式一致）──
  try {
    const drama = await db.drama.findUnique({
      where: { id: dramaId },
      select: { userId: true },
    })
    await generateEpisodeScript(episode.id, {
      duration: '120s',
      userId: drama?.userId ?? undefined,
    })
    return
  } catch (err) {
    console.warn(
      `[BatchPipeline] Toonflow script generation failed, falling back to script_rewriter agent:`,
      err instanceof Error ? err.message : err
    )
  }

  // ── Fallback: 旧 script_rewriter agent 改写 ──
  try {
    await executeAgent(
      'script_rewriter',
      episode.id,
      dramaId,
      '请将原始内容改写为标准剧本格式，使用read_episode_script工具读取内容，改写后用save_script工具保存。',
      undefined,
      { modelOverride: undefined }
    )
    // 兜底成功后同步剧本状态（Toonflow 失败时可能遗留 failed）
    const updated = await db.episode.findUnique({
      where: { id: episode.id },
      select: { scriptContent: true },
    })
    if (updated?.scriptContent?.trim()) {
      await db.episode.update({
        where: { id: episode.id },
        data: { scriptStatus: 'completed' },
      })
    }
  } catch (err) {
    console.error(`[BatchPipeline] Script rewrite failed:`, err)
    throw err
  }
}

export async function executeExtract(
  episode: { id: string },
  dramaId: string
): Promise<void> {
  // Check if already done
  const characters = await db.character.findMany({ where: { dramaId } })
  const scenes = await db.scene.findMany({ where: { dramaId } })
  if (characters.length > 0 || scenes.length > 0) return

  // Use extractor agent
  try {
    await executeAgent(
      'extractor',
      episode.id,
      dramaId,
      '请从剧本中提取所有角色、场景和道具信息。先使用read_script_for_extraction读取剧本，再使用read_existing_characters、read_existing_scenes和read_existing_props查看已有数据，最后用save_characters、save_scenes和save_props保存提取结果（注意去重）。道具只提取对剧情有推动作用的关键道具。',
      undefined,
      { modelOverride: undefined }
    )
  } catch (err) {
    console.error(`[BatchPipeline] Extract failed:`, err)
    throw err
  }
}

export async function executeVoiceAssign(
  episode: { id: string },
  dramaId: string
): Promise<void> {
  // Check if already done
  const characters = await db.character.findMany({ where: { dramaId } })
  if (characters.length === 0) return
  const unassigned = characters.filter((c) => !c.voiceId)
  if (unassigned.length === 0) return

  // Use voice_assigner agent
  try {
    await executeAgent(
      'voice_assigner',
      episode.id,
      dramaId,
      '请为所有角色分配合适的TTS音色。先使用get_characters获取角色列表，使用list_available_voices获取可用音色，然后根据角色性别、年龄、性格特征为每个角色分配最合适的音色。',
      undefined,
      { modelOverride: undefined }
    )
  } catch (err) {
    console.error(`[BatchPipeline] Voice assign failed:`, err)
    throw err
  }
}

export async function executeStoryboard(
  episode: { id: string },
  dramaId: string
): Promise<void> {
  // Check if already done
  const storyboards = await db.storyboard.findMany({ where: { episodeId: episode.id } })
  if (storyboards.length > 0) return

  // Use storyboard_breaker agent
  try {
    await executeAgent(
      'storyboard_breaker',
      episode.id,
      dramaId,
      '请将剧本拆解为分镜序列。先使用read_storyboard_context读取剧本、角色和场景信息，然后为每个镜头生成完整的分镜数据。⚠️重要：每个分镜的imagePrompt必须是6维度专业英文提示词（风格+构图+角色+场景+光线+画质），videoPrompt必须使用3秒分段XML格式。一步到位，无需二次增强。最后用save_storyboards保存所有分镜。',
      undefined,
      { modelOverride: undefined }
    )
  } catch (err) {
    console.error(`[BatchPipeline] Storyboard generation failed:`, err)
    throw err
  }
}

