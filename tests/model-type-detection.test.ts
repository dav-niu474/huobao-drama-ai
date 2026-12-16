import { describe, expect, it } from 'vitest'
import { getTypeTagColor, inferModelType, inferModelTypes, mediaTypeToCategory } from '@/lib/model-type-detection'

describe('model type detection', () => {
  it('detects video models case-insensitively', () => expect(inferModelType('Sora-2').mediaType).toBe('video'))
  it('detects image models', () => expect(inferModelType('stable-diffusion-xl').endpoint).toBe('image-generation'))
  it('detects Agnes model families', () => {
    expect(inferModelType('agnes-image-2.5-flash').mediaType).toBe('image')
    expect(inferModelType('agnes-video-3.0-preview').mediaType).toBe('video')
    for (const model of ['agnes-2.5-flash', 'agnes-3.0-flash', 'agnes-2.5-pro']) {
      expect(inferModelType(model).mediaType).toBe('text')
    }
  })
  it('detects audio models', () => expect(inferModelType('CosyVoice').label).toBe('TTS'))
  it('detects Edge TTS neural voices as audio so they show in the TTS model list', () => {
    for (const voice of ['zh-CN-XiaoxiaoNeural', 'zh-CN-YunxiNeural', 'zh-CN-YunjianNeural', 'zh-CN-XiaoyiNeural']) {
      expect(inferModelType(voice).mediaType).toBe('audio')
    }
  })
  it('defaults unknown and empty IDs to text', () => {
    expect(inferModelType('custom-model')).toEqual({ mediaType: 'text', endpoint: 'openai-chat', label: 'TEXT' })
    expect(inferModelType('')).toEqual({ mediaType: 'text', endpoint: 'openai-chat', label: 'TEXT' })
  })
  it('prioritizes video over generic image-like names', () => expect(inferModelType('wan-video').mediaType).toBe('video'))
  it('maps a batch while preserving IDs', () => {
    expect(inferModelTypes(['gpt-4', 'flux-dev'])).toEqual([
      { id: 'gpt-4', name: 'gpt-4', type: 'text', typeLabel: 'TEXT' },
      { id: 'flux-dev', name: 'flux-dev', type: 'image', typeLabel: 'IMAGE' },
    ])
  })
  it('maps media categories', () => {
    expect(mediaTypeToCategory('text')).toBe('llm')
    expect(mediaTypeToCategory('audio')).toBe('tts')
    expect(mediaTypeToCategory('image')).toBe('image')
    expect(mediaTypeToCategory('video')).toBe('video')
  })
  it('returns stable tag colors', () => expect(getTypeTagColor('video')).toEqual({ bg: 'bg-orange-500/10', text: 'text-orange-400', border: 'border-orange-500/30' }))
})
