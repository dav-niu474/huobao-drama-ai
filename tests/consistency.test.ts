import { describe, expect, it } from 'vitest'
import {
  buildConsistencyPrompt,
  buildStoryboardConsistencyPrompt,
  filterReferencesByCharacterWhitelist,
  orderReferenceImages,
  type CollectedReferences,
} from '@/lib/reference-collector'
import { actorAnchorImage, deriveConsistencySeed } from '@/lib/actor-modeling'

const references: CollectedReferences = {
  characterImages: [
    { id: 'c1', name: '林岚', imageUrl: '/portrait.png', anchorImageUrl: '/actor-front.png', description: '短黑发，左眉有痣', visualFingerprint: '{"eyes":"深棕色"}' },
    { id: 'c2', name: '顾舟', imageUrl: '/gu.png', description: '银发' },
  ],
  sceneImages: [{ location: '旧车站', imageUrl: '/station.png', description: '雨夜站台' }],
  allImageUrls: ['/actor-front.png', '/portrait.png', '/gu.png', '/station.png'],
}

describe('consistency helpers', () => {
  it('copies character appearance and fingerprint verbatim into the prompt', () => {
    const prompt = buildConsistencyPrompt('她推开门', {
      characterImages: [references.characterImages[0]], sceneImages: [], allImageUrls: [],
    })
    expect(prompt).toContain('短黑发，左眉有痣')
    expect(prompt).toContain('{"eyes":"深棕色"}')
  })

  it('orders storyboard prompt sections as anchors, scene, action, and camera', () => {
    const prompt = buildStoryboardConsistencyPrompt({
      characterAnchors: ['林岚：短黑发'], scene: '旧车站', action: '推开门', camera: '近景，缓慢推进',
    })
    expect(prompt.indexOf('林岚：短黑发')).toBeLessThan(prompt.indexOf('SCENE:'))
    expect(prompt.indexOf('SCENE:')).toBeLessThan(prompt.indexOf('ACTION:'))
    expect(prompt.indexOf('ACTION:')).toBeLessThan(prompt.indexOf('CAMERA:'))
  })

  it('filters characters through the explicit cast whitelist', () => {
    const filtered = filterReferencesByCharacterWhitelist(references, ['c1'])
    expect(filtered.characterImages.map((character) => character.name)).toEqual(['林岚'])
    expect(filtered.allImageUrls).toEqual(['/actor-front.png', '/portrait.png', '/station.png'])
  })

  it('prioritizes actor/character anchors, deduplicates URLs, and reports missing anchors', () => {
    expect(orderReferenceImages(['/front.png', '/same.png'], ['/same.png', '/scene.png']))
      .toEqual(['/front.png', '/same.png', '/scene.png'])
    const filtered = filterReferencesByCharacterWhitelist(references, [])
    expect(filtered.warnings?.some((warning) => warning.includes('No character anchor image'))).toBe(true)
  })

  it('uses the actor front portrait as the anchor and derives a stable seed', () => {
    expect(actorAnchorImage({ referenceImages: JSON.stringify([
      { label: '侧面', url: '/side.png' }, { label: '正面', url: '/front.png' },
    ]) })).toBe('/front.png')
    expect(deriveConsistencySeed('drama-1', 'character-1')).toBe(deriveConsistencySeed('drama-1', 'character-1'))
    expect(deriveConsistencySeed('drama-1', 'character-1')).not.toBe(deriveConsistencySeed('drama-1', 'character-2'))
  })
})
