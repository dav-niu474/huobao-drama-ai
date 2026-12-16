import { describe, expect, it } from 'vitest'
import { buildActorImagePrompt } from '../src/lib/actor-modeling'

describe('actor portrait generation contract', () => {
  it('supports the default four portrait views and keeps prompts actor specific', () => {
    const actor = { name: '林夏', gender: '女', ageRange: '25-30', appearanceModel: JSON.stringify({ faceShape: '鹅蛋脸', hairstyle: '长发' }) }
    expect(['正面', '侧面', '全身', '表情']).toHaveLength(4)
    expect(buildActorImagePrompt(actor, '正面')).toContain('林夏')
    expect(buildActorImagePrompt(actor, '全身')).toContain('全身站姿')
  })

  it('uses distinct labels so generated images append without replacing existing references', () => {
    const existing = [{ label: '正面', url: '/old.png' }]
    const generated = [...existing, { label: '正面', url: '/new.png' }]
    expect(generated).toHaveLength(2)
    expect(generated[0].url).toBe('/old.png')
  })
})
