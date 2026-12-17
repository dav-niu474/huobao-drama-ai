import { db } from '@/lib/db'
import { userIdContext } from './shared'
import { getActiveProviderForUser } from './providers'
import { withAiRetry, friendlyUpstreamError } from './retry'

export const ttsMethods = {
  async generateTts(
    storyboardId: string,
    text: string,
    voiceId?: string,
    voiceStyle?: string
  ): Promise<string> {
    const provider = await getActiveProviderForUser('tts', userIdContext.getStore())
    const persistAudio = async (audioDataUrl: string) => {
      await db.storyboard.update({ where: { id: storyboardId }, data: { ttsAudioUrl: audioDataUrl } })
      return audioDataUrl
    }
    const fallbackToEdge = async (cause: unknown): Promise<string> => {
      console.warn('[generateTts] falling back to Edge TTS:', cause instanceof Error ? cause.message : cause)
      try {
        const { synthesizeEdgeTts } = await import('@/lib/edge-tts')
        return await persistAudio(await synthesizeEdgeTts(text, voiceId, voiceStyle))
      } catch (fallbackError) {
        const original = cause instanceof Error ? cause.message : String(cause)
        const fallback = fallbackError instanceof Error ? fallbackError.message : String(fallbackError)
        throw new Error(`语音合成失败（原错误：${original}；Edge TTS 回退错误：${fallback}）`)
      }
    }
    if (!provider) return fallbackToEdge(new Error('未配置语音合成供应商'))

    if (provider.provider === 'edge-tts') {
      try {
        const { synthesizeEdgeTts } = await import('@/lib/edge-tts')
        return await persistAudio(await synthesizeEdgeTts(text, voiceId || provider.model, voiceStyle))
      } catch (error) {
        await db.storyboard.update({ where: { id: storyboardId }, data: { ttsAudioUrl: null } })
        throw error
      }
    }

    // z-ai-sdk: use z-ai-web-dev-sdk for TTS (no API key required)
    if (provider.provider === 'z-ai-sdk') {
      try {
        const { default: ZAI } = await import('z-ai-web-dev-sdk')
        const zai = await ZAI.create()
        // SDK's TTS accepts optional model, input, voice, speed
        // If model is empty or 'cogtts', let the SDK use its default
        const ttsBody: { input: string; voice?: string; speed?: number; model?: string } = {
          input: text,
          speed: 1.0,
        }
        if (voiceId) ttsBody.voice = voiceId
        // Only pass model if it's a real model name (not 'cogtts' placeholder)
        if (provider.model && provider.model !== 'cogtts') {
          ttsBody.model = provider.model
        }

        const response: Response = await withAiRetry(
          () => zai.audio.tts.create(ttsBody as any) as Promise<Response>,
          'generateTts(z-ai-sdk)'
        )
        if (!response.ok) {
          const errText = await response.text().catch(() => 'Unknown error')
          throw new Error(friendlyUpstreamError(response.status, errText))
        }
        // The SDK returns the raw Response — convert to data URL
        const contentType = response.headers.get('content-type') || 'audio/mpeg'
        const ext = contentType.includes('wav') ? 'wav' : contentType.includes('ogg') ? 'ogg' : 'mp3'
        const buffer = Buffer.from(await response.arrayBuffer())
        const base64 = buffer.toString('base64')
        const audioDataUrl = `data:audio/${ext};base64,${base64}`
        await db.storyboard.update({
          where: { id: storyboardId },
          data: { ttsAudioUrl: audioDataUrl },
        })
        return audioDataUrl
      } catch (err: any) {
        console.error('[z-ai-sdk] TTS failed:', err.message)
        return fallbackToEdge(new Error(`Z.ai 语音合成失败: ${err.message}`))
      }
    }

    try {
      let audioDataUrl = ''

      // All providers use the adapter pattern
      const { getTTSAdapter } = await import('@/lib/adapters/tts')
      const adapter = getTTSAdapter(provider.provider)
      const config = { baseUrl: provider.baseUrl, apiKey: provider.apiKey, model: provider.model }

      const req = adapter.buildGenerateRequest(config, { text, voiceId, speed: 1.0, voiceStyle })
      console.log(`[generateTts] provider=${provider.provider}, model=${config.model}, voiceId=${voiceId}, text=${text.slice(0, 30)}...`)
      const res = await withAiRetry(
        () =>
          fetch(req.url, {
            method: req.method,
            headers: req.headers,
            body: JSON.stringify(req.body),
            signal: AbortSignal.timeout(60_000),
          }),
        'generateTts(HTTP)'
      )

      if (!res.ok) {
        const errText = await res.text().catch(() => 'Unknown error')
        throw new Error(friendlyUpstreamError(res.status, errText))
      }

      // Try JSON first, then binary
      const contentType = res.headers.get('content-type') || ''
      if (contentType.includes('application/json')) {
        const jsonResult = await res.json()
        const parsed = adapter.parseResponse(jsonResult)
        if (parsed.audioHex) {
          // MiniMax/Chatfire returns hex-encoded audio
          const buffer = Buffer.from(parsed.audioHex, 'hex')
          const base64 = buffer.toString('base64')
          audioDataUrl = `data:audio/${parsed.format || 'mp3'};base64,${base64}`
        } else if (parsed.audioBase64) {
          audioDataUrl = `data:audio/${parsed.format || 'wav'};base64,${parsed.audioBase64}`
        }
      } else {
        // Binary audio response (OpenAI, etc.)
        const buffer = Buffer.from(await res.arrayBuffer())
        const base64 = buffer.toString('base64')
        audioDataUrl = `data:audio/wav;base64,${base64}`
      }

      return audioDataUrl
    } catch (error) {
      await db.storyboard.update({
        where: { id: storyboardId },
        data: { ttsAudioUrl: null },
      })
      throw error
    }
}

}
