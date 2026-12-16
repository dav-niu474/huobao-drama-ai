import { describe, expect, it } from 'vitest'
import { actorCompleteness, actorToCharacterData, buildActorImagePrompt, parseActorModels } from '../src/lib/actor-modeling'

const actor = {
  name: '林夏', gender: '女', ageRange: '25-30', height: '168cm', bodyType: '纤细',
  appearanceModel: JSON.stringify({ faceShape: '鹅蛋脸', hairstyle: '长发', hairColor: '黑色', skinTone: '白皙', temperament: ['冷静'], signatureFeatures: '眼角痣' }),
  performanceModel: JSON.stringify({ personality: '坚韧', genres: ['悬疑'], emotions: ['克制'], dialogueStyle: '简洁', actingNotes: '眼神有戏' }),
  voiceModel: JSON.stringify({ voiceId: 'v1', voiceStyle: '清亮', speed: 1, accent: '普通话' }),
  referenceImages: JSON.stringify([{ label: '正面', url: '/front.png' }]), visualFingerprint: JSON.stringify({ eye: 'brown' }), styleLock: true, tags: '[]',
}

describe('actor modeling', () => {
  it('parses JSON model fields and reports completeness with missing items', () => {
    expect(parseActorModels(actor).appearanceModel.faceShape).toBe('鹅蛋脸')
    expect(actorCompleteness(actor)).toEqual({ score: 100, missing: [] })
    const partial = actorCompleteness({ name: '林夏' })
    expect(partial.score).toBeGreaterThanOrEqual(0)
    expect(partial.score).toBeLessThan(100)
    expect(partial.missing).toContain('gender')
  })

  it('builds prompts for the requested portrait angle', () => {
    expect(buildActorImagePrompt(actor, '正面')).toContain('正面肖像')
    expect(buildActorImagePrompt(actor, '侧面')).toContain('侧面肖像')
    expect(buildActorImagePrompt(actor, '全身')).toContain('全身站姿')
    expect(buildActorImagePrompt(actor, '表情')).toContain('表情组')
    expect(buildActorImagePrompt(actor, '正面')).toContain('眼角痣')
  })

  it('maps actor modeling into Character fields', () => {
    expect(actorToCharacterData(actor, '女主', 'protagonist')).toMatchObject({
      name: '女主', role: 'protagonist', gender: '女', voiceId: 'v1', imageUrl: '/front.png', styleLock: true,
      personality: '坚韧；眼神有戏',
    })
  })
})
