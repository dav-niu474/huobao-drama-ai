import { describe, expect, it } from 'vitest'
import { resolveClaudeEndpoint } from '../src/lib/claude-endpoint'

describe('resolveClaudeEndpoint', () => {
  it('guides users when the provider or key is missing', () => {
    const result = resolveClaudeEndpoint(null)
    expect(result).toEqual({
      ok: false,
      reason: '请在设置 → LLM 供应商中配置 Anthropic 或兼容网关的 API Key 后再运行剧组 Agent。',
    })

    expect(resolveClaudeEndpoint({ provider: 'anthropic' })).toMatchObject({ ok: false })
  })

  it('accepts the official Anthropic endpoint and removes a trailing slash', () => {
    expect(resolveClaudeEndpoint({
      provider: 'anthropic',
      apiKey: 'sk-anthropic-test',
      baseUrl: 'https://api.anthropic.com/',
      model: 'claude-sonnet-4-5',
    })).toEqual({
      ok: true,
      apiKey: 'sk-anthropic-test',
      baseUrl: 'https://api.anthropic.com',
      model: 'claude-sonnet-4-5',
    })
  })

  it('accepts an Anthropic compatible gateway when the model is Claude', () => {
    expect(resolveClaudeEndpoint({
      provider: 'custom',
      apiKey: 'gateway-test-key',
      baseUrl: 'https://gateway.example.com/v1/',
      model: 'claude-opus-4-5',
    })).toMatchObject({
      ok: true,
      apiKey: 'gateway-test-key',
      baseUrl: 'https://gateway.example.com/v1',
      model: 'claude-opus-4-5',
    })
  })

  it('rejects ordinary OpenAI compatible providers', () => {
    const result = resolveClaudeEndpoint({
      provider: 'openai',
      apiKey: 'sk-openai-test',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o',
    })
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.reason).toContain('当前 LLM 供应商不兼容 Claude Agent 协议')
      expect(result.reason).toContain('Anthropic')
      expect(result.reason).not.toContain('sk-openai-test')
    }
  })

  it('never puts an API key in a rejection reason', () => {
    const secret = 'secret-key-that-must-not-leak'
    const result = resolveClaudeEndpoint({ provider: 'openai', apiKey: secret, model: 'gpt-4o' })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).not.toContain(secret)
  })
})
