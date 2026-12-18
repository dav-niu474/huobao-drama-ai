import { request } from './client'
import type { Drama, DramaDetail, Episode, EpisodeDetail, Character, Scene, Prop, Storyboard, Asset } from '../store'
import type { Novel, ArtStyleInfo, StorySkillInfo, SettingsResponse, AiCategory, ProviderConfig } from './types'

export const settings = {
// ---- Settings ----
  settings: {
    get: () => request<SettingsResponse>('/api/settings'),

    save: (data: {
      category: AiCategory
      provider: string
      name?: string
      apiKey?: string
      baseUrl?: string
      model?: string
      isActive?: boolean
      protocol?: string
      models?: string | null
      imageUnitPrice?: number | null
      imagePriceCurrency?: string | null
    }) =>
      request<{ providers: Record<AiCategory, ProviderConfig[]> }>('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),

    // Discover available models from a provider's /models endpoint.
    // Used by the Settings page Edit mode to populate the model list.
    discoverModels: (baseUrl: string, apiKey: string, protocol?: string) =>
      request<{
        models: Array<{ id: string; name: string; type: string; capability: 'llm'|'image'|'video'|'tts'; typeLabel?: string }>
      }>('/api/settings/discover-models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ baseUrl, apiKey, protocol }),
      }),

    // Test connection to a custom provider by sending a minimal
    // chat-completion request.
    testConnection: (
      baseUrl: string,
      apiKey: string,
      model?: string,
      protocol?: string,
      models?: Array<{ id: string; type: string }>
    ) =>
      request<{ success: boolean; message?: string; model?: string; error?: string }>(
        '/api/settings/test-connection',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ baseUrl, apiKey, model, protocol, models }),
        }
      ),
  },

// ---- User Provider (per-user API key overrides) ----
  userProvider: {
    get: () =>
      request<{ providers: Record<string, ProviderConfig[]> }>('/api/settings/user-provider'),

    save: (data: {
      category: string
      provider: string
      name?: string
      apiKey: string
      baseUrl?: string
      model?: string
      isActive?: boolean
      protocol?: string
      models?: string | null
      imageUnitPrice?: number | null
      imagePriceCurrency?: string | null
    }) =>
      request<{ providers: Record<string, ProviderConfig[]> }>('/api/settings/user-provider', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),

    delete: (data: { category: string; provider: string }) =>
      request<{ providers: Record<string, ProviderConfig[]> }>('/api/settings/user-provider', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),

    // Deactivate ALL user providers for the current user in the given category.
    // Used when admin switches to a platform AiProvider — clears the
    // user-level override so the platform key takes effect.
    deactivate: (category: string) =>
      request<{ success: boolean; providers: Record<string, ProviderConfig[]> }>(
        `/api/settings/user-provider?category=${encodeURIComponent(category)}`,
        { method: 'DELETE' }
      ),
  }
}
