import { describe, expect, it } from 'vitest'
import { assessCharacterAnchor, assessPromptCompleteness, buildImagePrompt, checkGeneratedImageQuality, estimateImageGenerationCost, getImageNegativePrompt, getImageParameters, isAllowedImageMimeType } from '@/lib/image-generation'

describe('professional image prompt and parameters', () => {
  it('assembles purpose, anchors, project style, and scene fields', () => {
    const prompt = buildImagePrompt({ purpose: 'scene', description: 'Rainy alley', anchors: { clothing: 'red coat' }, projectStyle: 'neo noir', timeOfDay: 'night', spatialLayers: 'wet foreground, alley midground' })
    expect(prompt).toContain('Rainy alley')
    expect(prompt).toContain('clothing: red coat')
    expect(prompt).toContain('neo noir')
    expect(prompt).toContain('night')
    expect(prompt).toContain('wet foreground')
    expect(getImageNegativePrompt('scene')).toContain('watermark')
  })

  it('provides use-specific dimensions and quality-aware candidate estimates', () => {
    expect(getImageParameters('character_portrait')).toMatchObject({ width: 1024, height: 1536, quality: 'standard' })
    expect(getImageParameters('character_turnaround')).toMatchObject({ width: 1536, height: 1024 })
    expect(estimateImageGenerationCost(3, 0.2, 'high')).toBeCloseTo(0.9)
    expect(estimateImageGenerationCost(2, 0.2, 'standard')).toBeCloseTo(0.4)
    expect(estimateImageGenerationCost(0, 0.2)).toBeNull()
  })

  it('checks PNG dimensions, ratio, and the image MIME whitelist', () => {
    const png = Buffer.alloc(24)
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(png, 0)
    png.write('IHDR', 12, 'ascii')
    png.writeUInt32BE(1024, 16)
    png.writeUInt32BE(1536, 20)

    expect(checkGeneratedImageQuality(png, { targetRatio: 1024 / 1536 })).toMatchObject({
      ok: true,
      width: 1024,
      height: 1536,
      warnings: [],
    })
    expect(checkGeneratedImageQuality(png, { targetRatio: 2 })).toMatchObject({
      ok: false,
      width: 1024,
      height: 1536,
    })
    expect(isAllowedImageMimeType('image/png')).toBe(true)
    expect(isAllowedImageMimeType('application/pdf')).toBe(false)
  })

  it('assesses the four character anchor inputs without side effects', () => {
    expect(assessCharacterAnchor({
      appearance: '短黑发，红色外套，左眉有痣',
      lockedReferenceImage: '/locked.png',
      voiceStyle: '低沉清晰',
    })).toEqual({ score: 100, missing: [], ready: true })

    const incomplete = assessCharacterAnchor({ appearance: '黑发' })
    expect(incomplete.ready).toBe(false)
    expect(incomplete.missing).toEqual(expect.arrayContaining(['外貌描述', '参考图或主图', '音色']))
  })

  it('checks editable prompt anchor elements', () => {
    expect(assessPromptCompleteness('短黑发，红色外套，左眉有痣的角色')).toMatchObject({ score: 100, missing: [], ready: true })
    expect(assessPromptCompleteness('只写一个人')).toMatchObject({ ready: false, missing: expect.arrayContaining(['发型', '服装', '标记要素']) })
  })
})
