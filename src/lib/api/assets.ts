import { request } from './client'
import type { Drama, DramaDetail, Episode, EpisodeDetail, Character, Scene, Prop, Storyboard, Asset } from '../store'
import type { Novel, ArtStyleInfo, StorySkillInfo } from './types'

export const assets = {
// ---- Scenes ----
  scenes: {
    list: (dramaId: string) =>
      request<{ scenes: Scene[] }>(`/api/dramas/${dramaId}/scenes`).then(
        (r) => r.scenes
      ),

    create: (dramaId: string, data: Partial<Scene>) =>
      request<Scene>(`/api/dramas/${dramaId}/scenes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),
  },

// ---- Props ----
  props: {
    list: (dramaId: string) =>
      request<{ props: Prop[] }>(`/api/dramas/${dramaId}/props`).then(
        (r) => r.props
      ),

    create: (dramaId: string, data: Partial<Prop>) =>
      request<Prop>(`/api/dramas/${dramaId}/props`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),

    update: (propId: string, data: Partial<Prop>) =>
      request<Prop>(`/api/props/${propId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),

    delete: (propId: string) =>
      fetch(`/api/props/${propId}`, { method: 'DELETE' }).then((r) => {
        if (!r.ok) throw new Error(`Delete prop failed: ${r.status}`)
      }),
  },

// ---- Scene Images ----
  sceneImages: {
    list: (sceneId: string) =>
      request<{ images: any[] }>(`/api/scenes/${sceneId}/images`).then(r => r.images),

    create: (sceneId: string, data: { timeOfDay?: string; angle?: string; description?: string; generateImage?: boolean }) =>
      request<any>(`/api/scenes/${sceneId}/images`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),

    update: (sceneId: string, imageId: string, data: { isSelected?: boolean; description?: string }) =>
      request<any>(`/api/scenes/${sceneId}/images/${imageId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),

    delete: (sceneId: string, imageId: string) =>
      fetch(`/api/scenes/${sceneId}/images/${imageId}`, { method: 'DELETE' }).then(r => {
        if (!r.ok) throw new Error(`Delete scene image failed: ${r.status}`)
      }),
  },

// ---- Asset Library ----
  assets: {
    list: (params?: {
      category?: string
      search?: string
      tag?: string
      page?: number
      limit?: number
    }) => {
      const qs = new URLSearchParams()
      if (params?.category) qs.set('category', params.category)
      if (params?.search) qs.set('search', params.search)
      if (params?.tag) qs.set('tag', params.tag)
      if (params?.page) qs.set('page', String(params.page))
      if (params?.limit) qs.set('limit', String(params.limit))
      const query = qs.toString()
      return request<{
        assets: Asset[]
        total: number
        page: number
        limit: number
        totalPages: number
      }>(`/api/assets${query ? `?${query}` : ''}`)
    },

    get: (id: string) =>
      request<{ asset: Asset & { characters?: any[]; scenes?: any[]; props?: any[] } }>(`/api/assets/${id}`),

    create: (data: {
      name: string
      category: string
      subcategory?: string
      tags?: string[]
      thumbnail?: string
      isPublic?: boolean
      description?: string
      imagePrompt?: string
      imageUrls?: string[]
      data?: Record<string, any>
      sourceType?: string
      sourceId?: string
    }) =>
      request<{ asset: Asset }>('/api/assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),

    update: (id: string, data: {
      name?: string
      subcategory?: string
      tags?: string[]
      thumbnail?: string
      isPublic?: boolean
      description?: string
      imagePrompt?: string
      imageUrls?: string[]
      data?: Record<string, any> | string
    }) =>
      request<{ asset: Asset }>(`/api/assets/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),

    delete: (id: string) =>
      fetch(`/api/assets/${id}`, { method: 'DELETE' }).then((r) => {
        if (!r.ok) throw new Error(`Delete asset failed: ${r.status}`)
      }),

    apply: (assetId: string, dramaId: string) =>
      request<{
        result: any
        assetName: string
        assetCategory: string
      }>(`/api/assets/${assetId}/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dramaId }),
      }),
  }
}
