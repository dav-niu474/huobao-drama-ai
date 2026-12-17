import { request } from '../client'
import type { Storyboard } from '../../store'

export const storyboards = {
    list: (episodeId: string) =>
      request<{ storyboards: Storyboard[] }>(
        `/api/episodes/${episodeId}/storyboards`
      ).then((r) => r.storyboards),

    create: (episodeId: string, data: Partial<Storyboard>) =>
      request<Storyboard>(`/api/episodes/${episodeId}/storyboards`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),

    update: (id: string, data: Partial<Storyboard>) =>
      request<Storyboard>(`/api/storyboards/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),

    reorder: (episodeId: string, orderedIds: string[]) =>
      request<{ storyboards: Storyboard[] }>(`/api/episodes/${episodeId}/storyboards/reorder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderedIds }),
      }),

}