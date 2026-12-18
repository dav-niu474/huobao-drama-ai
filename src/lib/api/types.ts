import type {
  Drama,
  DramaDetail,
  Episode,
  EpisodeDetail,
  Character,
  Scene,
  Prop,
  Storyboard,
  Asset,
} from '../store'

// ============================================================
// Helper — typed fetch wrapper
// ============================================================

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, options)
  if (!res.ok) {
    // Try to parse error body — some endpoints return structured error JSON
    // (e.g. { error: "...", episodes: [...], totalGenerated: 0 }) that the
    // caller needs to inspect. If we can parse JSON, return it as the result
    // so the caller can check fields like totalGenerated.
    const text = await res.text().catch(() => 'Unknown error')
    try {
      const json = JSON.parse(text)
      // If the response has an 'error' field AND no other useful fields,
      // throw it as an Error (preserving existing behavior for simple errors).
      // But if it has episodes/totalGenerated etc., return it so the caller
      // can handle partial failures gracefully.
      if (json.error && !json.episodes && json.totalGenerated === undefined) {
        const e = new Error(json.error || text)
        // 附带 HTTP 状态码，供调用方区分 404（资源已删除）与其它错误并自愈
        ;(e as Error & { status?: number }).status = res.status
        throw e
      }
      // Return structured error response for the caller to handle
      return json as T
    } catch (parseErr) {
      if (parseErr instanceof Error && parseErr.message !== text) {
        throw parseErr // Re-throw if it was a JSON.parse success with error field
      }
      {
        const e = new Error(`API ${res.status}: ${text.slice(0, 200)}`)
        ;(e as Error & { status?: number }).status = res.status
        throw e
      }
    }
  }
  return res.json() as Promise<T>
}

// ============================================================
// Provider config types
// ============================================================

// ============================================================
// Novel types
// ============================================================

export interface Novel {
  id: string
  dramaId: string
  title: string
  chapters: string  // JSON: [{ index, title, content }]
  parsedContent: string  // JSON: parsed events/skeleton data
  parseStatus: string  // pending | parsing | parsed | failed
  fileSize: number
  fileName: string
  createdAt: string
  updatedAt: string
}

export interface ArtStyleInfo {
  key: string
  name: string
  description: string
  thumbnailUrl: string | null
}

export interface StorySkillInfo {
  key: string
  name: string
  description: string
}

export type AiCategory = 'llm' | 'image' | 'video' | 'tts'

export interface ProviderConfig {
  category: AiCategory
  provider: string
  name: string
  apiKey: string
  baseUrl: string
  model: string
  isActive: boolean
  protocol?: string
  models?: string | null
  imageUnitPrice?: number | null
  imagePriceCurrency?: string | null
}

export interface ModelOption {
  id: string       // Model identifier used in API calls
  name: string     // Display name
  tags?: string[]  // Tags like '推荐', '免费', '快速', '最新'
}

export interface ProviderPreset {
  provider: string
  name: string
  defaultBaseUrl: string
  defaultModel: string
  description: string
  envKey: string
  availableModels?: ModelOption[] // Selectable models for this provider
}

export interface SettingsResponse {
  providers: Record<AiCategory, ProviderConfig[]>
  presets: Record<AiCategory, ProviderPreset[]>
}


