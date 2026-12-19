// Per-shot asset references: which characters / scene / props a storyboard
// shot explicitly cites. Stored on Storyboard as JSON id lists
// (characterIds / propIds, default "[]") plus a single sceneId.
// Legacy rows predate these fields, so every reader must tolerate
// undefined / null / malformed JSON and treat it as "nothing selected".

/** Parse a stored JSON id list (or an already-parsed array) into string ids. */
export function parseIdList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((v): v is string => typeof v === 'string' && v.length > 0)
  }
  if (typeof value !== 'string' || !value.trim()) return []
  try {
    const parsed: unknown = JSON.parse(value)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((v): v is string => typeof v === 'string' && v.length > 0)
  } catch {
    return []
  }
}

export function serializeIdList(ids: string[]): string {
  return JSON.stringify([...new Set(ids.filter(Boolean))])
}

/** Toggle one id in a selection list, preserving order of the rest. */
export function toggleId(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((v) => v !== id) : [...ids, id]
}

/** True when a PATCH payload value is a valid stored id list. */
export function isValidIdListJson(value: unknown): boolean {
  if (typeof value !== 'string') return false
  try {
    const parsed: unknown = JSON.parse(value)
    return Array.isArray(parsed) && parsed.every((v) => typeof v === 'string')
  } catch {
    return false
  }
}
