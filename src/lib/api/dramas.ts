import { request } from './client'
import type { Drama, DramaDetail, Episode, EpisodeDetail, Character, Scene, Prop, Storyboard, Asset } from '../store'
import type { Novel, ArtStyleInfo, StorySkillInfo } from './types'

export const dramas = {
// ---- Dramas ----
  dramas: {
    list: () =>
      request<{ dramas: Drama[] }>('/api/dramas').then((r) => r.dramas),

    get: (id: string) =>
      request<DramaDetail>(`/api/dramas/${id}`),

    create: (data: Partial<Drama>) =>
      request<Drama>('/api/dramas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),

    update: (id: string, data: Partial<Drama>) =>
      request<Drama>(`/api/dramas/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),

    delete: (id: string) =>
      fetch(`/api/dramas/${id}`, { method: 'DELETE' }).then(async (r) => {
        if (!r.ok) {
          let detail = `Delete drama failed: ${r.status}`
          try {
            const body = await r.json()
            if (body.error) detail = body.error
          } catch {}
          throw new Error(detail)
        }
      }),

    getCostStats: (id: string) =>
      request<{
        totalCredits: number
        byCategory: Record<string, number>
        byProvider: Record<string, number>
        byModel: Record<string, { credits: number; count: number }>
        byEpisode: Array<{ episodeId: string; episodeTitle: string; credits: number }>
        dailyTrend: Array<{ date: string; credits: number }>
        recentGenerations: Array<{
          id: string
          category: string
          provider: string
          model: string
          credits: number
          tokensUsed: number
          count: number
          createdAt: string
        }>
      }>(`/api/dramas/${id}/cost-stats`),

    // ---- Script Generation Workbench (v0.8 PR-C) ----
    generateSkeleton: (dramaId: string) =>
      request<{ skeleton: string; novelId: string }>(
        `/api/dramas/${dramaId}/generate-skeleton`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        }
      ),

    generateStrategy: (dramaId: string, skeletonContent: string) =>
      request<{ strategy: string; novelId: string }>(
        `/api/dramas/${dramaId}/generate-strategy`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ skeletonContent }),
        }
      ),

    generateScripts: (
      dramaId: string,
      data: {
        skeleton?: string
        strategy?: string
        startEpisode?: number
        endEpisode?: number
        targetDuration?: string
        genreStyle?: string
        targetPlatform?: string
        modelSelection?: string
      }
    ) =>
      request<{
        error?: string
        episodes: Array<{
          id: string
          episodeNumber: number
          title: string
          scriptStatus: string
        }>
        totalGenerated: number
      }>(`/api/dramas/${dramaId}/generate-scripts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),

    getScriptStatus: (dramaId: string) =>
      request<{
        dramaId: string
        totalEpisodes: number
        episodes: Array<{
          id: string
          episodeNumber: number
          title: string
          scriptStatus: string
          sourceChapterIds: string
        }>
      }>(`/api/dramas/${dramaId}/script-status`),

    renumberEpisodes: (dramaId: string) =>
      request<{ success: boolean; total: number; changed: number }>(
        `/api/dramas/${dramaId}/renumber-episodes`, { method: 'POST' }
      ),

    // ---- Asset Extraction + Style Polishing (v0.8 PR-D) ----
    extractAssets: (dramaId: string, episodeIds?: string[]) =>
      request<{ characters: number; scenes: number; props: number; dramaId: string }>(
        `/api/dramas/${dramaId}/extract-assets`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ episodeIds }),
        }
      ),

    getExtractStatus: (dramaId: string) =>
      request<{
        assetStatus: string
        totalCharacters: number
        totalScenes: number
        totalProps: number
        lastExtractionAt?: string
      }>(`/api/dramas/${dramaId}/extract-status`),

    polishPrompts: (dramaId: string, artStyle?: string, overwriteExisting?: boolean) =>
      request<{ polished: number; skipped: number }>(
        `/api/dramas/${dramaId}/polish-prompts`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ artStyle, overwriteExisting }),
        }
      ),

    // ---- Batch Pipeline Orchestration (v0.8 PR-G) ----
    startBatchPipeline: (dramaId: string, episodeIds?: string[]) =>
      request<{ batchId: string; totalEpisodes: number; status: string }>(
        `/api/dramas/${dramaId}/batch-pipeline`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ episodeIds }),
        }
      ),

    getBatchStatus: (dramaId: string) =>
      request<{
        batchId: string
        status: 'running' | 'completed' | 'paused' | 'failed'
        totalEpisodes: number
        completedEpisodes: number
        currentEpisode: number
        currentStep: string
        progressPercent: number
        episodes: Array<{
          episodeId: string
          episodeNumber: number
          title: string
          status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped'
          completedSteps: number
          totalSteps: number
          currentStep: string | null
          /** 软失败步骤的错误明细（供前端展示与重试失败集） */
          stepErrors?: string[]
          error?: string
        }>
      }>(`/api/dramas/${dramaId}/batch-status`),

    pauseBatchPipeline: (dramaId: string) =>
      request<{ status: string }>(`/api/dramas/${dramaId}/batch-pipeline/pause`, {
        method: 'POST',
      }),

    resumeBatchPipeline: (dramaId: string) =>
      request<{ status: string }>(`/api/dramas/${dramaId}/batch-pipeline/resume`, {
        method: 'POST',
      }),

    // ---- Drama Final Cut (整剧成片：合并全部集成片 + 整剧连播) ----
    getDramaMergeStatus: (dramaId: string) =>
      request<{
        dramaId: string
        dramaTitle: string
        finalVideoUrl: string | null
        finalVideoDuration: number
        dramaMergedAt: string | null
        episodes: {
          total: number
          withVideo: number
          missing: number
          estimatedDuration: number
          list: Array<{
            id: string
            episodeNumber: number
            title: string
            hasVideo: boolean
            duration: number
          }>
        }
        canMerge: boolean
        ffmpegAvailable: boolean
      }>(`/api/dramas/${dramaId}/merge`),

    mergeDrama: (dramaId: string) =>
      request<{
        drama: Drama
        merge: {
          url: string
          duration: number
          episodesMerged: number
          totalEpisodes: number
          failedEpisodes: string[]
        }
      }>(`/api/dramas/${dramaId}/merge`, {
        method: 'POST',
      }),

    getDashboard: (dramaId: string) =>
      request<any>(`/api/dramas/${dramaId}/dashboard`),

    // 小说 → 分集：按每集章节数把小说拆成多集
    splitEpisodes: (
      dramaId: string,
      data: {
        text?: string
        fileName?: string
        chaptersPerEpisode?: number // 0 = 自动
        replace?: boolean
        startNumber?: number
      }
    ) =>
      request<{
        success: boolean
        chapterCount: number
        chaptersPerEpisode: number
        episodeCount: number
        episodes: Array<{
          id: string
          episodeNumber: number
          title: string
          chapterCount: number
        }>
      }>(`/api/dramas/${dramaId}/split-episodes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),
  },

// ---- Create from Script ----
  createFromScript: async (data: {
    title: string
    genre: string
    style: string
    episodes: Array<{ title: string; rawContent: string }>
    characters?: Array<{ name: string; role?: string; gender?: string; description?: string }>
    scenes?: Array<{ location: string; timeOfDay?: string; description?: string }>
    props?: Array<{ name: string; category?: string; description?: string }>
    autoStartPipeline?: boolean
  }) =>
    request<{
      drama: Drama
      episodes: Episode[]
      characters: Character[]
      scenes: Scene[]
      props: Prop[]
      pipelineStarted: boolean
    }>('/api/dramas/create-from-script', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }),

// ---- Drama Art Style ----
  artStyle: {
    list: (dramaId: string) =>
      request<{
        styles: ArtStyleInfo[]
        storySkills: StorySkillInfo[]
      }>(`/api/dramas/${dramaId}/set-style`),

    set: (dramaId: string, artStyle: string) =>
      request<{
        drama: Drama
        artStyle: string
      }>(`/api/dramas/${dramaId}/set-style`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ artStyle }),
      }),
  }
}
