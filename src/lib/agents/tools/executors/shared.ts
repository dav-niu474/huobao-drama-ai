import { AsyncLocalStorage } from 'async_hooks'

// ============================================================
// Temporary Storage for Uploaded Script Text
// Used by script_parser agent to read uploaded text.
// Keyed by a temp ID passed from the API route.
// ============================================================

const uploadedTextStore = new Map<string, string>()

/**
 * Store uploaded text for the script_parser agent to read later.
 * Returns a temp ID that should be passed in the agent message.
 */
export function storeUploadedText(text: string): string {
  const tempId = `upload_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  uploadedTextStore.set(tempId, text)
  // Auto-cleanup after 30 minutes
  setTimeout(() => uploadedTextStore.delete(tempId), 30 * 60 * 1000)
  return tempId
}

/**
 * Retrieve and remove uploaded text by temp ID.
 * If no tempId is provided, falls back to the AsyncLocalStorage context.
 */
export function consumeUploadedText(tempId?: string): string | null {
  const id = tempId ?? uploadContext.getStore()
  if (!id) return null
  const text = uploadedTextStore.get(id)
  if (text) {
    uploadedTextStore.delete(id)
  }
  return text || null
}

// ============================================================
// Parsed Script Result Store
// The save_parsed_script executor validates and returns the
// parsed data. The result is captured by the agent execution
// loop and returned to the API caller.
// ============================================================

export interface ParsedScriptResult {
  title: string
  genre: string
  style: string
  totalEpisodes: number
  episodes: Array<{
    title: string
    content: string
    scenes: Array<{
      sceneNumber: number
      location: string
      timeOfDay: string
      description: string
      content: string
    }>
  }>
  characters: Array<{
    name: string
    role: string  // 'protagonist' | 'supporting' | 'minor'
    gender: string
    description: string
  }>
  scenes: Array<{
    location: string
    timeOfDay: string
    description: string
  }>
  props: Array<{
    name: string
    description: string
  }>
  summary: string
}

// AsyncLocalStorage carries the per-request upload tempId so the
// script_parser agent tools can read uploaded text without a module-level global.
export const uploadContext = new AsyncLocalStorage<string>()

/**
 * Run a callback within an upload-temp-id context.
 * Agent tools executed inside `callback` can call `readUploadedText`
 * (or `consumeUploadedText()` without args) to retrieve the uploaded text.
 */
export function runWithUploadTempId<T>(tempId: string, callback: () => Promise<T>): Promise<T> {
  return uploadContext.run(tempId, callback)
}

/**
 * @deprecated Use `runWithUploadTempId(tempId, callback)` instead.
 * Kept for backward compatibility — no-op since the tempId is now
 * propagated via AsyncLocalStorage.
 */
export function setCurrentUploadTempId(_tempId: string): void {
  // no-op: use runWithUploadTempId to set the ALS context.
}

/**
 * @deprecated No-op kept for backward compatibility.
 */
export function clearCurrentUploadTempId(): void {
  // no-op: ALS context auto-unwinds.
}

export type ToolExecutor = (
  params: Record<string, unknown>,
  context: { episodeId: string; dramaId: string }
) => Promise<unknown>

// ============================================================
