import { request } from './client'
import { dramas } from './dramas'
import type { Drama, DramaDetail, Episode, EpisodeDetail, Character, Scene, Prop, Storyboard, Asset } from '../store'
import type { Novel, ArtStyleInfo, StorySkillInfo } from './types'

export const novels = {
// ---- Novels ----
  novels: {
    upload: async (file: File, dramaId: string) => {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('dramaId', dramaId)

      const res = await fetch('/api/novels', {
        method: 'POST',
        body: formData,
      })

      if (!res.ok) {
        const text = await res.text().catch(() => 'Unknown error')
        throw new Error(`Upload novel failed: ${text}`)
      }

      return res.json() as Promise<{
        novel: Novel
        chapters: Array<{ index: number; title: string; content: string }>
      }>
    },

    // Upload pasted text as a novel — alternative to file upload
    uploadText: async (dramaId: string, text: string, title?: string) => {
      const res = await fetch('/api/novels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dramaId,
          text,
          fileName: title ? `${title}.txt` : 'pasted-text.txt',
          source: 'paste',
        }),
      })

      if (!res.ok) {
        const errText = await res.text().catch(() => 'Unknown error')
        throw new Error(`Upload text novel failed: ${errText}`)
      }

      return res.json() as Promise<{
        novel: Novel
        chapters: Array<{ index: number; title: string; content: string }>
      }>
    },

    get: (id: string) =>
      request<Novel & {
        chapters: Array<{ index: number; title: string; content: string }>
      }>(`/api/novels/${id}`),

    delete: (id: string) =>
      fetch(`/api/novels/${id}`, { method: 'DELETE' }).then(async (r) => {
        if (!r.ok) {
          let detail = `Delete novel failed: ${r.status}`
          try {
            const body = await r.json()
            if (body.error) detail = body.error
          } catch {}
          throw new Error(detail)
        }
      }),

    parse: (id: string) =>
      request<{
        novelId: string
        status: string
        message: string
      }>(`/api/novels/${id}/parse`, {
        method: 'POST',
      }),

    parseStatus: (id: string) =>
      request<{
        status: string
        current: number
        total: number
        message: string
        parsedContent?: string
      }>(`/api/novels/${id}/parse-status`),

    // Reparse an existing novel's chapters with the improved parser.
    reparse: (id: string) =>
      request<{
        chapters: Array<{ index: number; title: string; content: string }>
      }>(`/api/novels/${id}/reparse`, {
        method: 'POST',
      }),

    // PATCH a single field (skeleton/strategy/events) into the novel's
    // parsedContent JSON. Used by the script workbench to persist edits.
    updateParsedContent: (id: string, key: string, value: string) =>
      request<{ success: boolean; key: string }>(
        `/api/novels/${id}/parsed-content`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key, value }),
        }
      ),

    // Get novel by drama ID (convenience method for script workbench)
    getByDramaId: async (dramaId: string) => {
      // First find the novel linked to this drama
      const drama = await dramas.dramas.get(dramaId)
      // The novel is linked via dramaId in the Novel table
      // We need to find it through the novels endpoint
      // Since Novel has a unique dramaId, we can query directly
      const res = await fetch(`/api/novels?dramaId=${dramaId}`)
      if (!res.ok) {
        // Fallback: try to get novel from drama detail's novel relation
        return null as any
      }
      return res.json() as Promise<Novel & {
        chapters: Array<{ index: number; title: string; content: string }>
      } | null>
    },

    // Upload novel for drama (convenience for script workbench drag-drop)
    uploadForDrama: async (dramaId: string, file: File) => {
      return novels.novels.upload(file, dramaId)
    },
  }
}
