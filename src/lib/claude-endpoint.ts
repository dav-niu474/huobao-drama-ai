export interface ClaudeEndpointProvider {
  provider?: string
  apiKey?: string
  baseUrl?: string
  model?: string
}

export type ClaudeEndpointResult =
  | { ok: true; apiKey: string; baseUrl?: string; model?: string }
  | { ok: false; reason: string }

const CONFIGURE_ANTHROPIC_MESSAGE =
  '请在设置 → LLM 供应商中配置 Anthropic 或兼容网关的 API Key 后再运行剧组 Agent。'

const INCOMPATIBLE_PROVIDER_MESSAGE =
  '当前 LLM 供应商不兼容 Claude Agent 协议，请在设置中添加 Anthropic 预设并设为启用，或填写 Anthropic 兼容网关。'

export function resolveClaudeEndpoint(
  provider: ClaudeEndpointProvider | null,
): ClaudeEndpointResult {
  const apiKey = provider?.apiKey?.trim()
  if (!provider || !apiKey) return { ok: false, reason: CONFIGURE_ANTHROPIC_MESSAGE }

  const baseUrl = provider.baseUrl?.trim().replace(/\/+$/, '') || undefined
  const model = provider.model?.trim() || undefined
  const isClaudeEndpoint = provider.provider === 'anthropic'
    || Boolean(baseUrl?.toLowerCase().includes('anthropic'))
    || Boolean(model?.toLowerCase().startsWith('claude'))

  if (!isClaudeEndpoint) return { ok: false, reason: INCOMPATIBLE_PROVIDER_MESSAGE }

  return { ok: true, apiKey, baseUrl, model }
}
