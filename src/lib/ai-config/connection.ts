import type { AiCategory } from '@/lib/provider-presets'
import { userIdContext } from './shared'
import { getActiveProviderForUser } from './providers'
import { friendlyUpstreamError } from './retry'
import { chatMethods } from './chat'
import { imageMethods } from './image'

export const connectionMethods = {
  async testConnection(category: AiCategory): Promise<{
    success: boolean
    provider?: string
    model?: string
    error?: string
    responsePreview?: string
  }> {
    try {
      const provider = await getActiveProviderForUser(category, userIdContext.getStore())
      if (!provider) {
        return {
          success: false,
          error: `未配置 ${category.toUpperCase()} 供应商，请在设置中配置 API Key`,
        }
      }

      if (category === 'llm') {
        // Detect TTS model being tested under LLM category (e.g., mimo-v2.5-tts)
        // TTS models require assistant message + audio parameter
        const isTtsModel = /tts|speech/i.test(provider.model)
        if (isTtsModel) {
          // Use TTS adapter for TTS models even when tested under LLM
          const { getTTSAdapter } = await import('@/lib/adapters/tts')
          const adapter = getTTSAdapter(provider.provider)
          const config = { baseUrl: provider.baseUrl, apiKey: provider.apiKey, model: provider.model }
          const req = adapter.buildGenerateRequest(config, { text: '你好', voiceId: undefined, speed: 1.0 })
          const res = await fetch(req.url, { method: req.method, headers: req.headers, body: JSON.stringify(req.body) })
          if (!res.ok) {
            const text = await res.text().catch(() => '')
            throw new Error(friendlyUpstreamError(res.status, text))
          }
          const contentType = res.headers.get('content-type') || ''
          let preview = ''
          if (contentType.includes('application/json')) {
            const jsonResult = await res.json()
            const parsed = adapter.parseResponse(jsonResult)
            preview = parsed.audioBase64
              ? `语音合成测试成功，格式: ${parsed.format}`
              : '语音合成返回数据为空'
          } else {
            const buffer = Buffer.from(await res.arrayBuffer())
            preview = `语音合成测试成功，数据大小: ${(buffer.length / 1024).toFixed(1)}KB`
          }
          return {
            success: true,
            provider: provider.name,
            model: provider.model,
            responsePreview: preview,
          }
        }

        const response = await chatMethods.chat('Say "OK" and nothing else.', undefined, {
          max_tokens: 10,
          temperature: 0,
        })
        return {
          success: true,
          provider: provider.name,
          model: provider.model,
          responsePreview: response.slice(0, 100),
        }
      }

      if (category === 'image') {
        // Test image generation with a minimal request
        const base64 = await imageMethods.generateImage('a single red dot on white background')
        const preview = base64 ? `图片生成成功，数据大小: ${(base64.length / 1024).toFixed(1)}KB` : '图片生成返回空'
        return {
          success: true,
          provider: provider.name,
          model: provider.model,
          responsePreview: preview,
        }
      }

      if (category === 'tts') {
        // Use adapter pattern for TTS test
        const { getTTSAdapter } = await import('@/lib/adapters/tts')
        const adapter = getTTSAdapter(provider.provider)
        const config = { baseUrl: provider.baseUrl, apiKey: provider.apiKey, model: provider.model }
        const req = adapter.buildGenerateRequest(config, { text: '你好', voiceId: undefined, speed: 1.0 })
        const res = await fetch(req.url, { method: req.method, headers: req.headers, body: JSON.stringify(req.body) })
        if (!res.ok) {
          const text = await res.text().catch(() => '')
          throw new Error(friendlyUpstreamError(res.status, text))
        }
        const contentType = res.headers.get('content-type') || ''
        let preview = ''
        if (contentType.includes('application/json')) {
          const jsonResult = await res.json()
          const parsed = adapter.parseResponse(jsonResult)
          preview = parsed.audioBase64
            ? `语音合成成功，格式: ${parsed.format}`
            : '语音合成返回数据为空'
        } else {
          const buffer = Buffer.from(await res.arrayBuffer())
          preview = `语音合成成功，数据大小: ${(buffer.length / 1024).toFixed(1)}KB`
        }
        return {
          success: true,
          provider: provider.name,
          model: provider.model,
          responsePreview: preview,
        }
      }

      if (category === 'video') {
        // Video generation is async and takes too long for a connection test
        // Just verify the provider config is set
        return {
          success: true,
          provider: provider.name,
          model: provider.model,
          responsePreview: `${provider.name} 视频生成已配置（实际生成需较长时间，跳过测试）`,
        }
      }

      return {
        success: true,
        provider: provider.name,
        model: provider.model,
        responsePreview: `${provider.name} 已配置`,
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      }
    }
}

}
