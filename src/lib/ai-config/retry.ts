/** Shared provider error handling and retry policies. */

export function friendlyUpstreamError(status: number, text: string): string {
  const safeText = text
    .replace(/(Bearer\s+)[^\s"'<>]+/gi, '$1[已脱敏]')
    .replace(/((?:api[_-]?key|authorization|token)["'\s]*[:=]["'\s]*)[^\s,"'<>}]+/gi, '$1[已脱敏]')
    .slice(0, 200)
  const details = safeText ? `：${safeText}` : ''
  if (status === 401) return `AI 供应商认证失败 (HTTP 401)：请检查 API Key 是否正确配置${details}`
  if (status === 403 && /quota|额度|余额|insufficient[_ -]?(?:credit|balance)|billing/i.test(text)) return `供应商额度不足 (HTTP 403)：${safeText}`
  if (/ResourcePoolNoMatchingBinding|failed_precondition/i.test(text)) return `当前模型未开通或资源池未绑定 (HTTP ${status})：请在设置中切换模型或供应商`
  if (status === 404 || status === 410 || /model[_\s-]*(?:not[_\s-]*(?:found|exist(?:s)?|available)|unavailable)|\bmodel\b.{0,100}?(?:does not exist|doesn't exist|not found|not available|unavailable)|no such model|模型(?:不存在|不可用)/i.test(text)) return `模型不可用 (HTTP ${status})：请在设置中切换其他模型`
  if (status === 429 || /\b(?:video_)?queue_full\b/i.test(text)) return `上游繁忙或队列已满 (HTTP ${status})：请稍后重试`
  if (status === 503) return `上游服务暂时不可用 (HTTP ${status})：请稍后重试`
  return `AI 调用失败 (HTTP ${status})：${safeText}`
}

const AI_RETRY_DELAYS_MS = [2000, 8000, 20000]
function sleep(ms: number): Promise<void> { return new Promise((resolve) => setTimeout(resolve, ms)) }
export function isTransientAiError(err: unknown): boolean {
  if (!(err instanceof Error)) return false
  const msg = err.message || ''
  if (/\b429\b/.test(msg) || /rate[\s_-]?limit|限流|超限|请求过于频繁|请求频率/i.test(msg)) return true
  if (/HTTP 5\d{2}\b/.test(msg) || /[\(（]5\d{2}[\)）]/.test(msg)) return true
  return /fetch failed|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|socket hang up|network|timeout|timed?\s?out|aborted/i.test(msg)
}
export async function withAiRetry<T>(fn: () => Promise<T>, label: string): Promise<T> {
  let lastError: unknown
  for (let attempt = 0; attempt <= AI_RETRY_DELAYS_MS.length; attempt++) {
    try { return await fn() } catch (err) {
      lastError = err
      if (attempt >= AI_RETRY_DELAYS_MS.length || !isTransientAiError(err)) throw err
      const delay = AI_RETRY_DELAYS_MS[attempt]
      console.warn(`[aiClient.${label}] 第 ${attempt + 1} 次调用遇到瞬态错误，${delay / 1000}s 后自动重试:`, err instanceof Error ? err.message : err)
      await sleep(delay)
    }
  }
  throw lastError
}

const GENERATION_QUEUE_DELAYS_MS = [30_000, 90_000, 240_000]
export function isQueueFullError(err: unknown): boolean {
  if (!(err instanceof Error)) return false
  if (/HTTP 4\d{2}/.test(err.message) && !/HTTP 429/.test(err.message)) return false
  return /\b(?:video_)?queue_full\b|queue.{0,20}full|队列.{0,8}(?:满|繁忙)/i.test(err.message) || /HTTP (?:429|503)/.test(err.message)
}
export async function withGenerationSubmitRetry<T>(fn: () => Promise<T>, onRetry?: (attempt: number) => Promise<void>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try { return await fn() } catch (error) {
      if (!isQueueFullError(error) || attempt >= GENERATION_QUEUE_DELAYS_MS.length) throw error
      await onRetry?.(attempt + 1)
      await sleep(GENERATION_QUEUE_DELAYS_MS[attempt])
    }
  }
}
export function shouldAdoptGeneratedValue(state: { expectedUpdatedAt: Date; currentUpdatedAt: Date }): boolean { return state.expectedUpdatedAt.getTime() === state.currentUpdatedAt.getTime() }
export type GenerationSubmitState = 'not_submitted' | 'submitted' | 'unknown'
export function canSubmitGeneration(state: GenerationSubmitState): boolean { return state === 'not_submitted' }
export function resolveSubmitState(error: unknown): GenerationSubmitState { return isQueueFullError(error) ? 'not_submitted' : 'unknown' }
