import { describe, expect, it } from 'vitest'
import { ChatfireTTSAdapter, MiniMaxTTSAdapter, MiMoTTSAdapter } from '@/lib/adapters/tts'
import { pickEdgeVoice } from '@/lib/edge-tts'

describe('TTS adapters', () => {
  it('keeps supported Edge neural voices and maps style hints', () => {
    expect(pickEdgeVoice('zh-CN-XiaoyiNeural')).toBe('zh-CN-XiaoyiNeural')
    expect(pickEdgeVoice('voice-id', '男声')).toBe('zh-CN-YunxiNeural')
    expect(pickEdgeVoice(undefined, '浑厚男声')).toBe('zh-CN-YunjianNeural')
    expect(pickEdgeVoice('custom-voice')).toBe('zh-CN-XiaoxiaoNeural')
  })

  it('passes the selected voice and style to the MiniMax-compatible request', () => {
    const request = new MiniMaxTTSAdapter().buildGenerateRequest(
      { baseUrl: 'https://example.com', apiKey: 'key', model: 'speech-2.8-hd' },
      { text: '你好', voiceId: 'voice-a', voiceStyle: '温柔' }
    )
    expect((request.body as { voice_setting: unknown }).voice_setting).toMatchObject({ voice_id: 'voice-a' })
  })

  it('preserves voice and style in MiMo request fields', () => {
    const request = new MiMoTTSAdapter().buildGenerateRequest(
      { baseUrl: 'https://example.com/v1', apiKey: 'key', model: 'mimo-v2.5-tts' },
      { text: '你好', voiceId: 'Mia', voiceStyle: '温柔' }
    )
    expect((request.body as { audio: { voice: string } }).audio.voice).toBe('Mia')
    expect((request.body as { messages: Array<{ content: string }> }).messages[0].content).toBe('温柔')
  })

  it('reports Chatfire API errors instead of returning empty audio', () => {
    expect(() => new ChatfireTTSAdapter().parseResponse({
      base_resp: { status_code: 1001, status_msg: 'invalid key' },
    })).toThrow('Chatfire TTS API error: invalid key (code: 1001)')
  })
})
