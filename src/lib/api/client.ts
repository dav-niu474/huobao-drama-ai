export async function request<T>(url: string, options?: RequestInit): Promise<T> {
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

let _dbInitialized = false
let _dbInitPromise: Promise<void> | null = null

async function ensureDbReady(): Promise<void> {
  if (_dbInitialized) return
  if (_dbInitPromise) return _dbInitPromise

  _dbInitPromise = (async () => {
    // Try up to 2 times to initialize the database
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const res = await fetch('/api/migrate', { method: 'POST' })
        if (res.ok) {
          const data = await res.json()
          console.log(`[api] Database ready (attempt ${attempt}):`, data.message)
          _dbInitialized = true
          return
        }
        if (attempt < 2) {
          console.warn(`[api] Migration attempt ${attempt} failed, retrying...`)
          await new Promise((r) => setTimeout(r, 1000 * attempt))
        }
      } catch (err) {
        console.warn(`[api] Database init attempt ${attempt} error:`, err)
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 1000 * attempt))
        }
      }
    }
    // Even if migration fails, don't block the app
    _dbInitialized = true
  })()

  return _dbInitPromise
}

export { ensureDbReady }
