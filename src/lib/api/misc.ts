import { request } from './client'
import type { Drama, DramaDetail, Episode, EpisodeDetail, Character, Scene, Prop, Storyboard, Asset } from '../store'
import type { Novel, ArtStyleInfo, StorySkillInfo } from './types'

export const misc = {
// ---- Upload ----
  upload: {
    file: async (
      file: File,
      options: {
        storyboardId?: string
        characterId?: string
        sceneId?: string
        propId?: string
        fieldType?: string
      }
    ) => {
      const formData = new FormData()
      formData.append('file', file)
      if (options.storyboardId) formData.append('storyboardId', options.storyboardId)
      if (options.characterId) formData.append('characterId', options.characterId)
      if (options.sceneId) formData.append('sceneId', options.sceneId)
      if (options.propId) formData.append('propId', options.propId)
      if (options.fieldType) formData.append('fieldType', options.fieldType)

      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      })

      if (!res.ok) {
        const text = await res.text().catch(() => 'Unknown error')
        throw new Error(`Upload failed: ${text}`)
      }

      return res.json() as Promise<{ url: string; storyboard?: Storyboard; character?: Character; scene?: Scene; prop?: Prop }>
    },

    // Upload script file and extract text
    script: async (file: File) => {
      const formData = new FormData()
      formData.append('file', file)

      const res = await fetch('/api/upload/script', {
        method: 'POST',
        body: formData,
      })

      if (!res.ok) {
        const text = await res.text().catch(() => 'Unknown error')
        throw new Error(`Upload failed: ${text}`)
      }

      return res.json() as Promise<{
        text: string
        fileName: string
        fileSize: number
        fileType: string
        charCount: number
      }>
    },
  }
}
