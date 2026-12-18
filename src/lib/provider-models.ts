import { inferModelType } from './model-type-detection'

export type ProviderModelCapability = 'llm' | 'image' | 'video' | 'tts'
export interface ProviderModelEntry { id: string; name: string; capabilities: ProviderModelCapability[]; enabled: boolean }
export type WorkspaceModelSelection = Partial<Record<ProviderModelCapability, string>>
/** Persist a model choice with its provider so routing cannot drift to another active provider. */
export function encodeModelSelection(provider: string, model: string): string { return provider + "::" + model }
export function decodeModelSelection(value?: string): { provider?: string; model?: string } {
  if (!value) return {}
  const i = value.indexOf("::")
  return i >= 0 ? { provider: value.slice(0, i), model: value.slice(i + 2) } : { model: value }
}
/** Convert a legacy bare model id to the same provider::model value shown in Settings. */
export function normalizeModelSelection(value: string | undefined, records: Array<{ provider: string; name?: string; category: string; model?: string; models?: string | null; isActive?: boolean; apiKey?: string }>, capability: ProviderModelCapability): string | undefined {
  if (!value || value.includes('::')) return value
  const owner = enabledModelsForCapability(records, capability).find((entry) => entry.id === value)
  return owner ? encodeModelSelection(owner.provider, owner.id) : value
}
export const MODEL_CATEGORY_LABELS: Record<ProviderModelCapability, string> = {
  llm: '语言模型',
  image: '图片模型',
  video: '视频模型',
  tts: '配音模型',
}

export function resolveWorkspaceModels(
  defaults: WorkspaceModelSelection,
  overrides?: WorkspaceModelSelection | null,
): WorkspaceModelSelection {
  return { ...defaults, ...overrides }
}
export type ModelSelectionDefaults = Partial<Record<ProviderModelCapability, string>>

const CAPABILITIES: ProviderModelCapability[] = ['llm', 'image', 'video', 'tts']

export function capabilityForModelId(id: string): ProviderModelCapability {
  const mediaType = inferModelType(id).mediaType
  return mediaType === 'text' ? 'llm' : mediaType === 'audio' ? 'tts' : mediaType
}

function normalizeCapabilities(m: Record<string, unknown>): ProviderModelCapability[] {
  if (Array.isArray(m.capabilities)) {
    const caps = m.capabilities.filter((c): c is ProviderModelCapability => CAPABILITIES.includes(c as ProviderModelCapability))
    if (caps.length > 0) return caps
  }
  // Legacy entries stored a single `type` (text/image/video/audio)
  if (typeof m.type === 'string') {
    if (m.type === 'text') return ['llm']
    if (m.type === 'audio') return ['tts']
    if (CAPABILITIES.includes(m.type as ProviderModelCapability)) return [m.type as ProviderModelCapability]
  }
  return [capabilityForModelId(String(m.id))]
}

export function parseStoredModels(value: unknown): ProviderModelEntry[] {
  if (typeof value !== 'string' || !value.trim()) return []
  try {
    let parsed: unknown = JSON.parse(value)
    // Tolerate accidentally double-stringified JSON from older saves
    if (typeof parsed === 'string') parsed = JSON.parse(parsed)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((m): m is Record<string, unknown> => !!m && typeof m === 'object' && typeof (m as Record<string, unknown>).id === 'string')
      .map(m => ({
        id: String(m.id),
        name: typeof m.name === 'string' ? m.name : String(m.id),
        capabilities: normalizeCapabilities(m),
        enabled: m.enabled === true,
      }))
  } catch { return [] }
}

export function mergeDiscoveredModels(
  existing: ProviderModelEntry[],
  discovered: Array<{ id: string; name?: string; capability?: string; capabilities?: ProviderModelCapability[] }>,
): ProviderModelEntry[] {
  const old = new Map(existing.map(m => [m.id, m]))
  const fresh = discovered.map(m => {
    const prev = old.get(m.id)
    const discoveredCaps = m.capabilities?.length
      ? m.capabilities
      : CAPABILITIES.includes(m.capability as ProviderModelCapability)
        ? [m.capability as ProviderModelCapability]
        : [capabilityForModelId(m.id)]
    return {
      id: m.id,
      name: m.name || m.id,
      // Re-fetch keeps the user's enabled checks and capability overrides
      capabilities: prev?.capabilities ?? discoveredCaps,
      enabled: prev?.enabled ?? false,
    }
  })
  const ids = new Set(discovered.map(m => m.id))
  // Enabled models that disappeared upstream stay until the user unchecks them;
  // unchecked ones that are gone are dropped.
  return [...fresh, ...existing.filter(m => m.enabled && !ids.has(m.id))]
}

export function enabledModelsForCapability(
  records: Array<{ provider: string; name?: string; category: string; model?: string; models?: string | null; isActive?: boolean; apiKey?: string }>,
  capability: ProviderModelCapability,
): Array<{ id: string; name: string; providerName: string; provider: string }> {
  const found = new Map<string, { id: string; name: string; providerName: string; provider: string }>()
  for (const r of records) {
    if (r.models == null || r.models === '') {
      // Legacy record without a model list: its single saved model counts as
      // enabled for its category — but only when the provider is actually
      // configured. Preset catalog rows merged into settings responses carry
      // a default model with no key and must not leak into Models.
      const configured = r.isActive === true || Boolean(r.apiKey?.trim())
      if (configured && r.model && r.category === capability) {
        found.set(`${r.provider}:${r.model}`, { id: r.model, name: r.model, providerName: r.name || r.provider, provider: r.provider })
      }
      continue
    }
    for (const m of parseStoredModels(r.models)) {
      if (m.enabled && m.capabilities.includes(capability)) {
        found.set(`${r.provider}:${m.id}`, { id: m.id, name: m.name, providerName: r.name || r.provider, provider: r.provider })
      }
    }
  }
  return [...found.values()]
}

/** Keep project defaults aligned with the same enabled, capability-aware model source used by Settings. */
export function resolveModelSelectionDefaults(
  records: Array<{ provider: string; name?: string; category: string; model?: string; models?: string | null; isActive?: boolean; apiKey?: string }>,
  configured: ModelSelectionDefaults,
): ModelSelectionDefaults {
  const resolved: ModelSelectionDefaults = {}
  for (const capability of CAPABILITIES) {
    const available = enabledModelsForCapability(records, capability)
    const selected = configured[capability]
    if (selected) {
      const decoded = decodeModelSelection(selected)
      const match = available.find((model) => model.id === decoded.model && (!decoded.provider || model.provider === decoded.provider))
      if (match) resolved[capability] = decoded.provider ? encodeModelSelection(match.provider, match.id) : selected
    }
  }
  return resolved
}

export function humanizeDiscoverError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  if (/quota|额度|余额|insufficient/i.test(message)) return message.includes('额度不足') ? message : `供应商额度不足：${message.slice(0, 200)}`
  if (/401|unauthorized|invalid.*key/i.test(message)) return 'API Key 无效或无权限，请检查 Key 后重试'
  if (/403|forbidden/i.test(message)) return message.includes('HTTP 403') ? message : `供应商拒绝请求 (HTTP 403)：${message.slice(0, 200)}`
  if (/404|not found/i.test(message)) return '地址不对，请检查 Base URL 后重试'
  if (/timeout|timed out|network|fetch failed|econn/i.test(message)) return '连接超时，请检查网络后重试'
  return '获取模型列表失败，请检查 API Key 和 Base URL 后重试'
}
