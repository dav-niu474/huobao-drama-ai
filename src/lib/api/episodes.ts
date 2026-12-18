import { request } from './client'
import type { Drama, DramaDetail, Episode, EpisodeDetail, Character, Scene, Prop, Storyboard, Asset } from '../store'
import type { Novel, ArtStyleInfo, StorySkillInfo } from './types'

export const episodes = {
// ---- Episodes ----
  episodes: {
    list: (dramaId: string) =>
      request<{ episodes: Episode[] }>(`/api/dramas/${dramaId}/episodes`).then(
        (r) => r.episodes
      ),

    get: (id: string) =>
      request<EpisodeDetail>(`/api/episodes/${id}`),

    create: (dramaId: string, data: Partial<Episode>) =>
      request<Episode>(`/api/dramas/${dramaId}/episodes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),

    update: (id: string, data: Partial<Episode>) =>
      request<Episode>(`/api/episodes/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),

    delete: (id: string) =>
      fetch(`/api/episodes/${id}`, { method: 'DELETE' }).then((r) => {
        if (!r.ok) throw new Error(`Delete episode failed: ${r.status}`)
      }),

    // Regenerate script for a single episode. Calls the dedicated
    // /regenerate-script endpoint, which uses the script_generator agent and
    // returns the freshly-generated scriptContent inline.
    regenerateScript: (id: string) =>
      request<{ success: boolean; scriptContent: string }>(
        `/api/episodes/${id}/regenerate-script`,
        { method: 'POST' }
      ),

    // Generate script from this episode's novel chapters (Toonflow format).
    // duration: '90s' | '120s' | '180s' | '300s'
    generateScript: (
      id: string,
      options?: { duration?: string; instruction?: string; modelSelection?: string }
    ) =>
      request<{ success: boolean; scriptContent: string; duration: string }>(
        `/api/episodes/${id}/generate-script`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(options ?? {}),
        }
      ),

    // AI assistant Q&A about the current script / characters / storyboard.
    scriptChat: (
      id: string,
      question: string,
      history?: Array<{ role: 'user' | 'assistant'; content: string }>
    ) =>
      request<{ answer: string }>(`/api/episodes/${id}/script-chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, history }),
      }),

    // Pipeline status - detailed progress for each production step (11-step format)
    // Backend returns { steps: { rawContent: {...} }, summary: {...} }
    // Frontend expects { pipeline: { raw_content: {...} }, completedSteps, progressPercent }
    pipelineStatus: async (episodeId: string) => {
      const raw = await request<Record<string, unknown>>(`/api/episodes/${episodeId}/pipeline-status`)

      // Map backend status to frontend status
      const mapStatus = (s: string): 'pending' | 'active' | 'completed' => {
        if (s === 'done') return 'completed'
        if (s === 'partial') return 'active'
        return 'pending'
      }

      // Backend returns pipeline with stage-prefixed keys (e.g. 'script:raw', 'prod:chars')
      const rawPipeline = (raw.pipeline ?? {}) as Record<string, { status: string; completed: number; total: number; label?: string }>
      const summary = (raw.summary ?? {}) as Record<string, unknown>

      const pipeline: Record<string, { status: 'pending' | 'active' | 'completed'; completed: number; total: number; label?: string }> = {}

      for (const [key, stepData] of Object.entries(rawPipeline)) {
        pipeline[key] = {
          status: mapStatus(stepData.status),
          completed: stepData.completed,
          total: stepData.total,
          label: stepData.label,
        }
      }

      return {
        pipeline,
        steps: Object.keys(pipeline),
        completedSteps: (summary.completedSteps as number) ?? (raw.completedSteps as number) ?? 0,
        totalSteps: (summary.totalSteps as number) ?? (raw.totalSteps as number) ?? 12,
        progressPercent: (summary.overallProgress as number) ?? (raw.progressPercent as number) ?? 0,
      }
    },

    // Get compose data for client-side compositing
    compose: (episodeId: string, storyboardId: string) =>
      request<{
        storyboardId: string
        shotNumber: number
        title: string
        videoUrl: string
        audioUrl: string | null
        dialogue: string | null
        dialogueChar: string | null
        duration: number
        composeInstructions: {
          hasVideo: boolean
          hasAudio: boolean
          hasSubtitle: boolean
          steps: string[]
        }
      }>(`/api/episodes/${episodeId}/compose?storyboardId=${storyboardId}`),

    // Save composed result URL
    saveComposed: (episodeId: string, storyboardId: string, composedUrl: string) =>
      request<{ storyboard: Storyboard }>(`/api/episodes/${episodeId}/compose`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storyboardId, composedUrl }),
      }),

    // Preview what global assets will be imported into this episode
    previewImportAssets: (episodeId: string) =>
      request<{
        available: { characters: number; scenes: number; props: number }
        alreadyImported: { characters: number; scenes: number; props: number }
        globalAssetsImported: boolean
        items: {
          characters: Array<{ id: string; name: string; role: string; gender: string; alreadyImported: boolean }>
          scenes: Array<{ id: string; location: string; timeOfDay: string; alreadyImported: boolean }>
          props: Array<{ id: string; name: string; category: string }>
        }
      }>(`/api/episodes/${episodeId}/import-assets`),

    // Import global assets into this episode
    importAssets: (episodeId: string, overwrite?: boolean) =>
      request<{ imported: { characters: number; scenes: number; props: number }; globalAssetsImported: boolean }>(
        `/api/episodes/${episodeId}/import-assets`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ overwrite }),
        }
      ),

    // ── Novel import & event extraction (raw step) ──
    // Import pasted novel text — backend splits into chapters via splitChapters().
    importNovel: (
      episodeId: string,
      text: string,
      fileName?: string
    ) =>
      request<{
        success: boolean
        chapters: Array<{ index: number; title: string; content: string }>
        chapterCount: number
        textLength: number
        fileName?: string
      }>(`/api/episodes/${episodeId}/novel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, fileName }),
      }),

    // Import an uploaded .txt / .docx file.
    importNovelFile: async (episodeId: string, file: File) => {
      const formData = new FormData()
      formData.append('file', file)
      const res = await fetch(`/api/episodes/${episodeId}/novel`, {
        method: 'POST',
        body: formData,
      })
      if (!res.ok) {
        const text = await res.text().catch(() => 'Unknown error')
        try {
          const json = JSON.parse(text)
          throw new Error(json.error || text)
        } catch {
          throw new Error(`Upload failed: ${res.status}`)
        }
      }
      return res.json() as Promise<{
        success: boolean
        chapters: Array<{ index: number; title: string; content: string }>
        chapterCount: number
        textLength: number
        fileName?: string
      }>
    },

    // Fetch the stored chapters (and optional extracted events) for an episode.
    getNovelChapters: (episodeId: string) =>
      request<{
        chapters: Array<{
          index: number
          title: string
          content: string
          event?: string
          characters?: string
          mainline?: string
          density?: string
          estimatedDuration?: string
          emotion?: string
        }>
        rawContent: string
        hasEvents?: boolean
      }>(`/api/episodes/${episodeId}/novel`),

    // Run AI event extraction on the episode's chapters.
    extractEvents: (episodeId: string) =>
      request<{
        success: boolean
        events: Array<{
          chapterIndex: number
          title: string
          event: string
          characters: string
          mainline: string
          density: string
          estimatedDuration: string
          emotion: string
        }>
        chapters: Array<{
          index: number
          title: string
          content: string
          event?: string
          characters?: string
          mainline?: string
          density?: string
          estimatedDuration?: string
          emotion?: string
        }>
        chapterCount: number
      }>(`/api/episodes/${episodeId}/extract-events`, {
        method: 'POST',
      }),

    // Persist updated chapter list (after edits/deletes). Reuses the
    // generic episode PATCH endpoint — `sourceChapterIds` is an allowed
    // field there and is stored as JSON.
    saveNovelChapters: (
      episodeId: string,
      chapters: Array<{ index: number; title: string; content: string; event?: string; characters?: string; mainline?: string; density?: string; estimatedDuration?: string; emotion?: string }>
    ) =>
      request<Episode>(`/api/episodes/${episodeId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceChapterIds: chapters }),
      }).then(() => ({ success: true })),
  }
}
