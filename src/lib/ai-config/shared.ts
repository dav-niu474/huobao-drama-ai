import { AsyncLocalStorage } from 'async_hooks'

// ============================================================
// AsyncTaskError — signals that an AI provider returned an
// async task_id which the caller must poll for. Throwing this
// allows API routes to differentiate "task started" from real
// failures and return a 200 with the taskId for client polling.
// ============================================================

export class AsyncTaskError extends Error {
  taskId: string
  constructor(taskId: string) {
    super(`ASYNC_TASK:${taskId}`)
    this.name = 'AsyncTaskError'
    this.taskId = taskId
  }
}

// Re-export types and presets from the client-safe module
export type { AiCategory, ModelOption, ProviderPreset } from '@/lib/provider-presets'
export { PROVIDER_PRESETS } from '@/lib/provider-presets'

// Import for internal use
import { PROVIDER_PRESETS, type AiCategory, type ProviderPreset } from '@/lib/provider-presets'

// AsyncLocalStorage for per-request userId propagation into aiClient methods
export const userIdContext = new AsyncLocalStorage<string>()
export type GenerationContext = { selection?: { provider?: string; model?: string }; episodeId?: string; dramaId?: string; resolved?: Partial<Record<AiCategory, unknown>> }
export const generationContext = new AsyncLocalStorage<GenerationContext>()

// ============================================================
// Placeholder API key detection
// Treats common placeholder patterns (e.g. "your-key-here", "sk-your-...")
// as missing keys so providers fall back to the next configured option.
// ============================================================

const PLACEHOLDER_PATTERNS = [
  /^your-key-here$/i,
  /^sk-your-/i,
  /^nvapi-your-/i,
  /^tp-your-/i,
  /^change-this-/i,
  /^your-key$/i,
  /^your_api_key$/i,
  /^replace-?me$/i,
  /^xxx+$/i,
  /^<.+>$/i, // e.g. <YOUR_API_KEY>
]

export function isPlaceholderKey(key: string | null | undefined): boolean {
  if (!key) return true
  const trimmed = key.trim()
  if (!trimmed) return true
  return PLACEHOLDER_PATTERNS.some((p) => p.test(trimmed))
}

// ============================================================
// Reference Image Pre-fetching (for providers needing base64 inline data)
// ============================================================

/**
 * Fetch reference image URLs and convert them to base64 data.
 * Handles data: URLs, HTTP URLs, and internal /api/files/ paths.
 * Used by adapters like Gemini that need base64 inlineData in the request.
 */
export async function fetchReferenceImagesAsBase64(
  urls: string[]
): Promise<Array<{ base64: string; mimeType: string }>> {
  const results: Array<{ base64: string; mimeType: string }> = []

  for (const url of urls.slice(0, 3)) { // Limit to 3 reference images max
    try {
      if (url.startsWith('data:')) {
        // Data URL: extract base64 and mime type directly
        const match = url.match(/^data:(image\/[^;]+);base64,(.+)$/)
        if (match) {
          results.push({ base64: match[2], mimeType: match[1] })
        }
      } else {
        // Internal media: read straight from DB/local storage (no HTTP hop —
        // NEXT_PUBLIC_APP_URL is unset on Vercel, localhost would always fail)
        if (url.startsWith('/api/files/')) {
          const { readMediaFile } = await import('@/lib/file-storage')
          const buffer = await readMediaFile(url)
          if (buffer) { results.push({ base64: buffer.toString('base64'), mimeType: url.endsWith('.jpg')||url.endsWith('.jpeg') ? 'image/jpeg' : 'image/png' }); continue }
        }
        const fetchUrl = url.startsWith('/api/files/')
          ? `${process.env.NEXT_PUBLIC_APP_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000')}${url}`
          : url
        const res = await fetch(fetchUrl, { signal: AbortSignal.timeout(10000) })
        if (!res.ok) continue
        const contentType = res.headers.get('content-type') || 'image/png'
        const buffer = Buffer.from(await res.arrayBuffer())
        results.push({
          base64: buffer.toString('base64'),
          mimeType: contentType.split(';')[0],
        })
      }
    } catch (err) {
      console.warn('Failed to fetch reference image:', url, err)
    }
  }

  return results
}

