import { describe, expect, it } from 'vitest'
import { selectGenerationModel } from '@/lib/ai-config/resolution'

describe('generation model precedence', () => {
  it('uses episode > project > Models selection and preserves provider::model', () => {
    expect(selectGenerationModel(
      'image',
      JSON.stringify({ image: 'episode-provider::episode-image' }),
      JSON.stringify({ image: 'project-provider::project-image' }),
      JSON.stringify({ image: 'models-provider::models-image' }),
    )).toEqual({ provider: 'episode-provider', model: 'episode-image' })
    expect(selectGenerationModel(
      'video',
      JSON.stringify({}),
      JSON.stringify({ video: 'project-provider::project-video' }),
      JSON.stringify({ video: 'models-provider::models-video' }),
    )).toEqual({ provider: 'project-provider', model: 'project-video' })
  })

  it('does not select a builtin provider when an explicit selection is absent', () => {
    expect(selectGenerationModel('tts', undefined, undefined, undefined)).toEqual({})
  })

  it('supports legacy bare model IDs for compatibility', () => {
    expect(selectGenerationModel('llm', undefined, undefined, JSON.stringify({ llm: 'legacy-model' }))).toEqual({ model: 'legacy-model' })
  })
})
