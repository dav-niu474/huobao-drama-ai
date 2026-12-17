import { request } from './client'
import type { Drama, DramaDetail, Episode, EpisodeDetail, Character, Scene, Prop, Storyboard, Asset } from '../store'
import type { Novel, ArtStyleInfo, StorySkillInfo } from './types'

export const actors = {
// ---- Characters ----
  characters: {
    list: (dramaId: string) =>
      request<{ characters: Character[] }>(
        `/api/dramas/${dramaId}/characters`
      ).then((r) => r.characters),

    create: (dramaId: string, data: Partial<Character>) =>
      request<Character>(`/api/dramas/${dramaId}/characters`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),
  },

actors: {
    ready: () => request<{ actors: Array<{ id: string; name: string; temperament?: string; personality?: string; completeness?: number; completenessScore?: number; imageUrl?: string | null; portraitUrl?: string | null }> }>('/api/actors?status=ready').then((r) => r.actors),
    generatePortraits: (id: string, shotTypes?: string[]) => request<{ results: Array<{ shotType: string; imageUrl?: string; error?: string }>; actor: any }>(`/api/actors/${id}/generate-portraits`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ shotTypes }) }),
    hire: (dramaId: string, data: { actorId: string; roleName?: string; role?: string }) =>
      request<{ character: Character }>(`/api/dramas/${dramaId}/hire-actor`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
      }),
  },

// ---- Character Appearances ----
  appearances: {
    list: (characterId: string) =>
      request<{ appearances: any[] }>(`/api/characters/${characterId}/appearances`).then(r => r.appearances),

    create: (characterId: string, data: { label?: string; description?: string; imagePrompt?: string; generateImage?: boolean }) =>
      request<any>(`/api/characters/${characterId}/appearances`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),

    get: (characterId: string, appearanceId: string) =>
      request<any>(`/api/characters/${characterId}/appearances/${appearanceId}`),

    update: (characterId: string, appearanceId: string, data: { label?: string; selectedIndex?: number; imageUrl?: string }) =>
      request<any>(`/api/characters/${characterId}/appearances/${appearanceId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),

    delete: (characterId: string, appearanceId: string) =>
      fetch(`/api/characters/${characterId}/appearances/${appearanceId}`, { method: 'DELETE' }).then(r => {
        if (!r.ok) throw new Error(`Delete appearance failed: ${r.status}`)
      }),
  }
}
