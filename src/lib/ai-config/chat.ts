import { userIdContext } from './shared'
import { getGenerationProvider, getProviderForUserSelection } from './providers'
import { withAiRetry, friendlyUpstreamError } from './retry'
import { parseJsonFromLlmResponse } from './json'

export const chatMethods = {
  async chatCompletion(
    messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
    options?: {
      temperature?: number
      max_tokens?: number
      model?: string
      provider?: string
    }
  ) {
    const provider = (options?.provider || options?.model)
      ? await getProviderForUserSelection('llm', { provider: options?.provider, model: options?.model }, userIdContext.getStore())
      : await getGenerationProvider('llm', userIdContext.getStore())
    if (!provider) {
      throw new Error('未配置 LLM 供应商。请在设置中配置 API Key。')
    }

    // z-ai-sdk uses z-ai-web-dev-sdk instead of HTTP fetch — no API key required
    if (provider.provider === 'z-ai-sdk') {
      try {
        const { default: ZAI } = await import('z-ai-web-dev-sdk')
        const zai = await ZAI.create()
        const completion = await withAiRetry(
          () =>
            zai.chat.completions.create({
              model: provider.model,
              messages,
              temperature: options?.temperature ?? 0.7,
              max_tokens: options?.max_tokens ?? 4096,
            }),
          'chatCompletion(z-ai-sdk)'
        )
        return completion
      } catch (err: any) {
        console.error('[z-ai-sdk] chat failed:', err.message)
        // Fallback to HTTP if SDK fails (user may have configured ZAI_API_KEY env var)
        const errMsg = err.message || 'Z.ai SDK 调用失败'
        if (errMsg.includes('API key') || errMsg.includes('apiKey') || errMsg.includes('401')) {
          throw new Error('Z.ai 内置 LLM 认证失败：请检查是否安装 z-ai-web-dev-sdk 或配置其他 LLM 供应商')
        }
        throw new Error(`Z.ai LLM 调用失败: ${errMsg}`)
      }
    }

    const body = {
      model: provider.model,
      messages,
      temperature: options?.temperature ?? 0.7,
      max_tokens: options?.max_tokens ?? 4096,
    }

    const url = provider.baseUrl.endsWith('/chat/completions')
      ? provider.baseUrl
      : `${provider.baseUrl.replace(/\/$/, '')}/chat/completions`

    // Build headers — OpenRouter requires additional headers for app identification
    const headers: Record<string, string> = {
      Authorization: `Bearer ${provider.apiKey}`,
      'Content-Type': 'application/json',
    }
    if (provider.provider === 'openrouter') {
      headers['HTTP-Referer'] = 'https://starstage-drama-ai.vercel.app'
      headers['X-Title'] = 'AI Drama Creator'
    }

    return withAiRetry(async () => {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      })

      if (!res.ok) {
        const text = await res.text().catch(() => 'Unknown error')

        const friendlyError = friendlyUpstreamError(res.status, text)

        console.error(`[aiClient.chatCompletion] ${friendlyError}`, { status: res.status, url: provider.baseUrl, model: provider.model })
        throw new Error(friendlyError)
      }

      return res
    }, 'chatCompletion').then((res) => res.json())
  },

  async chat(
    prompt: string,
    systemPrompt?: string,
    options?: { temperature?: number; max_tokens?: number; model?: string; provider?: string }
  ): Promise<string> {
    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = []
    if (systemPrompt) {
      messages.push({ role: 'system', content: systemPrompt })
    }
    messages.push({ role: 'user', content: prompt })

    const response = await this.chatCompletion(messages, options)
    return response.choices?.[0]?.message?.content ?? ''
  },

  async chatJson<T = unknown>(
    messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
    options?: { temperature?: number; max_tokens?: number; model?: string; provider?: string }
  ): Promise<T> {
    const hasJsonInstruction = messages.some(
      (m) =>
        m.role === 'system' &&
        (m.content.toLowerCase().includes('json') ||
          m.content.toLowerCase().includes('json格式'))
    )

    const finalMessages = hasJsonInstruction
      ? messages
      : [
          ...messages,
          {
            role: 'system' as const,
            content:
              'IMPORTANT: You must respond with valid JSON only. ' +
              'Do not include any prose, explanations, or markdown formatting. ' +
              'Return the raw JSON object or array.',
          },
        ]

    const response = await this.chatCompletion(finalMessages, {
      // Structured JSON outputs (storyboards, extraction) are long;
      // the 4096 default truncates them mid-JSON and parsing fails.
      max_tokens: 16384,
      ...options,
      temperature: options?.temperature ?? 0.3,
    })

    const content = response.choices?.[0]?.message?.content ?? ''
    return parseJsonFromLlmResponse<T>(content)
}

}
