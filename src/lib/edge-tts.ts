import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts'

const EDGE_VOICES = {
  female: 'zh-CN-XiaoxiaoNeural',
  male: 'zh-CN-YunxiNeural',
  deepMale: 'zh-CN-YunjianNeural',
} as const

/** Resolve UI voice/style hints to a supported Chinese Edge neural voice. */
export function pickEdgeVoice(voiceId?: string, voiceStyle?: string): string {
  if (voiceId && /^zh-CN-.+Neural$/i.test(voiceId)) return voiceId

  const hint = `${voiceStyle || ''} ${voiceId || ''}`.toLowerCase()
  if (/浑厚|低沉|厚重|雄浑|deep|bass|baritone/.test(hint)) return EDGE_VOICES.deepMale
  if (/男|男性|male|man|masculine/.test(hint)) return EDGE_VOICES.male
  return EDGE_VOICES.female
}

export async function synthesizeEdgeTts(
  text: string,
  voiceId?: string,
  voiceStyle?: string
): Promise<string> {
  if (!text.trim()) throw new Error('语音合成文本不能为空')

  const tts = new MsEdgeTTS({ connectionTimeoutMs: 15_000, synthesisTimeoutMs: 60_000 })
  try {
    await tts.setMetadata(pickEdgeVoice(voiceId, voiceStyle), OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3)
    const { audioStream } = tts.toStream(text)
    const chunks: Buffer[] = []
    for await (const chunk of audioStream) chunks.push(Buffer.from(chunk))
    const audio = Buffer.concat(chunks)
    if (!audio.length) throw new Error('服务未返回音频数据')
    return `data:audio/mp3;base64,${audio.toString('base64')}`
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    throw new Error(`Edge TTS 合成失败：${detail}`)
  } finally {
    tts.close()
  }
}
