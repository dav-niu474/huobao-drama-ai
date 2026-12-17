import { describe, expect, it } from 'vitest'
import {
  CREW,
  artOutputSchema,
  directorOutputSchema,
  findAgentById,
  reviewerOutputSchema,
  screenwriterOutputSchema,
  voiceOutputSchema,
} from '../packages/agent-core/src/agents/crew'

describe('agent-core crew declarations', () => {
  it('declares the five production agents with complete contracts', () => {
    expect(CREW).toHaveLength(5)
    expect(new Set(CREW.map(agent => agent.id)).size).toBe(5)

    for (const agent of CREW) {
      expect(agent.role.length).toBeGreaterThan(0)
      expect(agent.instructions.length).toBeGreaterThan(0)
      expect(agent.skills.length).toBeGreaterThan(0)
      expect(agent.tools?.length).toBeGreaterThan(0)
      expect(agent.toolWhitelist).toEqual(agent.tools?.map(tool => tool.name))
      expect(agent.outputSchema).toBeDefined()
    }
  })

  it('finds agents by canonical id and aliases', () => {
    expect(findAgentById('director')?.role).toContain('导演')
    expect(findAgentById('writer')?.id).toBe('writer')
    expect(findAgentById('missing')).toBeUndefined()
  })

  it('accepts representative output for every Zod contract', () => {
    expect(screenwriterOutputSchema.parse({
      title: '初遇',
      logline: '两个陌生人在雨夜交换秘密。',
      scenes: [{
        sceneNumber: 1,
        heading: '内景—咖啡馆—夜',
        purpose: '让主角第一次正面冲突',
        description: '雨水贴在玻璃上，店内只剩一盏暖灯。',
        action: '林夏放下伞，抬眼看向门边的男人。',
        dialogue: [{ character: '林夏', text: '你也在等人吗？' }],
      }],
    }).scenes).toHaveLength(1)

    expect(directorOutputSchema.parse({
      shots: [{
        shotNumber: 1,
        title: '雨夜入场',
        shotType: 'wide',
        cameraAngle: 'eye-level',
        cameraMovement: 'dolly-in',
        action: '林夏推门进入咖啡馆。',
        dialogue: null,
        dialogueChar: null,
        duration: 5,
        imagePrompt: 'Cinematic film still, wide shot, woman entering a cafe, rainy night, warm practical light, 8k',
        videoPrompt: '<location>cafe</location><role>林夏</role><action>推门进入<n>抬头观察</action><atmosphere>雨夜</atmosphere><voice></voice>',
        atmosphere: '雨声与暖黄灯光形成反差。',
      }],
    }).shots).toHaveLength(1)

    const anchor = {
      name: '林夏',
      description: '黑色长发，白色衬衫，细长眉眼。',
      prompt: 'Cinematic portrait, young Chinese woman, long black hair, white blouse, soft light, 8k',
      referenceViews: ['front'] as const,
      locked: true,
    }
    expect(artOutputSchema.parse({
      styleBible: { visualStyle: 'cinematic realism', colorPalette: 'warm amber and cool blue', lighting: 'soft practical light' },
      characters: [anchor], scenes: [], props: [],
    }).characters).toHaveLength(1)

    expect(voiceOutputSchema.parse({
      assignments: [{
        character: '林夏', voiceId: 'voice-01', voiceName: '清亮女声', rationale: '贴合年轻、敏锐的性格。',
        delivery: { pace: 'measured', tone: '清亮', emotion: '克制而好奇' },
      }],
    }).assignments).toHaveLength(1)

    expect(reviewerOutputSchema.parse({
      status: 'revise', passed: false, score: 72, summary: '镜头可用，但缺少角色锚点。',
      issues: [{ severity: 'major', category: 'continuity', location: '镜头 3', message: '服装描述发生漂移。', recommendation: '恢复锁定锚点并重新生成。' }],
    }).status).toBe('revise')
  })

  it('rejects invalid enum values and incomplete output', () => {
    expect(directorOutputSchema.safeParse({ shots: [{ shotNumber: 1, shotType: 'invalid' }] }).success).toBe(false)
    expect(reviewerOutputSchema.safeParse({ status: 'pass', passed: true, score: 101, summary: 'ok', issues: [] }).success).toBe(false)
  })
})
