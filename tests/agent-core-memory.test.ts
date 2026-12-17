import { describe, expect, it } from 'vitest'
import {
  buildContext,
  distillWorkMemory,
  type ContextBudget,
  type ProductionState,
} from '../packages/agent-core/src/memory'

const productionState: ProductionState = {
  productionId: 'production-1',
  provenance: { source: 'production-snapshot', id: 'snapshot-1' },
  superseded: false,
}

function budget(totalTokens: number): ContextBudget {
  return {
    totalTokens,
    quotas: {
      systemSkills: 100,
      productionState: 100,
      episodeMemory: 100,
      semanticMemory: 100,
      currentInput: 100,
    },
  }
}

const exactCharacterCount = (text: string) => text.length

describe('agent-core memory and context builder', () => {
  it('compresses semantic recall before episode summaries, then summaries if needed', () => {
    const input = {
      systemPrompt: '',
      productionState,
      currentInput: '',
      episodeMemories: [{
        id: 'ep-1', episodeId: 'episode-1', kind: 'summary' as const, content: 'EPISODE',
        provenance: { source: 'episode-summary', episodeId: 'episode-1' }, superseded: false,
      }],
      semanticMemories: [{
        id: 'sem-1', category: 'preference' as const, content: 'SEMANTIC', relevance: 1,
        provenance: { source: 'user-preference', id: 'pref-1' }, superseded: false,
      }],
      countTokens: exactCharacterCount,
    }

    const semanticFirst = buildContext({ ...input, budget: budget(10) })
    expect(semanticFirst.sections.map(section => [section.kind, section.content])).toEqual([
      ['episode-memory', 'EPISODE'],
      ['semantic-memory', '…'],
    ])
    expect(semanticFirst.totalTokens).toBe(10)
    expect(semanticFirst.sections[0].compressed).toBe(false)
    expect(semanticFirst.sections[1].compressed).toBe(true)

    const bothLayers = buildContext({ ...input, budget: budget(5) })
    expect(bothLayers.sections.map(section => [section.kind, section.content])).toEqual([
      ['episode-memory', 'EPIS…'],
    ])
    expect(bothLayers.sections[0].compressed).toBe(true)
  })

  it('filters superseded memories and keeps system, skill, actor anchors, state, and input in stable order', () => {
    const result = buildContext({
      systemPrompt: 'SYSTEM',
      skills: [
        { id: 'z-skill', content: 'Z skill' },
        { id: 'a-skill', content: 'A skill', provenance: { source: 'skill-source', skillId: 'a-skill' } },
      ],
      productionState: {
        ...productionState,
        actorProfiles: [{ id: 'actor-1', key: '林岚', value: '短黑发', provenance: { source: 'actor-profile', id: 'actor-1' }, superseded: false }],
        characters: [{ id: 'shot-char', key: '服装', value: '蓝外套', provenance: { source: 'shot-state', id: 'shot-1' }, superseded: false }],
      },
      episodeMemories: [
        { id: 'old', episodeId: 'episode-1', kind: 'decision', content: '旧决定', provenance: { source: 'decision', id: 'decision-old' }, superseded: true },
        { id: 'current', episodeId: 'episode-1', kind: 'decision', content: '新决定', provenance: { source: 'decision', id: 'decision-new' }, superseded: false },
      ],
      semanticMemories: [
        { id: 'stale', category: 'style', content: '旧风格', provenance: { source: 'review', id: 'review-old' }, superseded: true },
        { id: 'live', category: 'style', content: '冷色调', provenance: { source: 'review', id: 'review-live' }, superseded: false },
      ],
      currentInput: '本镜输入',
      currentInputProvenance: { source: 'user', id: 'input-1' },
      budget: budget(1000),
      countTokens: exactCharacterCount,
    })

    expect(result.sections.map(section => section.kind)).toEqual([
      'system', 'skill', 'skill', 'actor-profile', 'production-state', 'episode-memory', 'semantic-memory', 'input',
    ])
    expect(result.sections.map(section => section.id)).toEqual([
      'system', 'skill:a-skill', 'skill:z-skill', 'production:actor-profiles', 'production:characters',
      'episode-memory:current', 'semantic-memory:live', 'input',
    ])
    expect(result.text).not.toContain('旧决定')
    expect(result.text).not.toContain('旧风格')
    expect(result.sections.find(section => section.id === 'episode-memory:current')?.provenance).toEqual([
      { source: 'decision', id: 'decision-new' },
    ])
    expect(result.sections.find(section => section.id === 'skill:a-skill')?.provenance).toEqual([
      { source: 'skill-source', skillId: 'a-skill' },
    ])
  })

  it('keeps the system, skills, production state, and current input intact when protected content exceeds budget', () => {
    const result = buildContext({
      systemPrompt: 'SYSTEM',
      skills: [{ id: 'core', content: 'SKILL' }],
      productionState: {
        ...productionState,
        actorProfiles: [{ id: 'actor-1', key: 'actor', value: 'ANCHOR', provenance: { source: 'actor-profile', id: 'actor-1' }, superseded: false }],
        costumes: [{ id: 'costume-1', key: 'costume', value: 'blue', provenance: { source: 'shot-state', id: 'shot-1' }, superseded: false }],
      },
      episodeMemories: [{
        id: 'episode-1', episodeId: 'episode-1', kind: 'summary', content: 'SUMMARY',
        provenance: { source: 'episode-summary', episodeId: 'episode-1' }, superseded: false,
      }],
      semanticMemories: [{
        id: 'semantic-1', category: 'style', content: 'STYLE',
        provenance: { source: 'style-review', id: 'review-1' }, superseded: false,
      }],
      currentInput: 'INPUT',
      budget: {
        totalTokens: 3,
        quotas: { systemSkills: 1, productionState: 1, episodeMemory: 100, semanticMemory: 100, currentInput: 1 },
      },
      countTokens: exactCharacterCount,
    })

    expect(result.sections.map(section => [section.kind, section.content])).toEqual([
      ['system', 'SYSTEM'],
      ['skill', 'SKILL'],
      ['actor-profile', 'actor: "ANCHOR"'],
      ['production-state', 'costume: "blue"'],
      ['input', 'INPUT'],
    ])
    expect(result.sections.every(section => !section.compressed)).toBe(true)
    expect(result.overBudgetBy).toBeGreaterThan(0)
  })

  it('distills working memory into both durable layers while retaining source provenance', () => {
    const distilled = distillWorkMemory([
      {
        id: 'observation-1', content: '用户选了 Take B',
        provenance: { source: 'tool-result', taskId: 'task-7', episodeId: 'episode-2' },
      },
    ], { now: '2026-12-16T12:00:00.000Z', episodeId: 'episode-2', episodeNumber: 2 }, {
      toEpisode: item => ({ id: 'decision-1', episodeId: 'episode-2', kind: 'take-selection', content: item.content }),
      toSemantic: item => ({ id: 'preference-1', category: 'preference', content: item.content, relevance: 0.9 }),
    })

    expect(distilled.episodes[0]).toMatchObject({
      superseded: false,
      createdAt: '2026-12-16T12:00:00.000Z',
      provenance: {
        source: 'work-memory', id: 'observation-1', taskId: 'task-7',
        derivedFrom: [{ source: 'tool-result', taskId: 'task-7', episodeId: 'episode-2' }],
      },
    })
    expect(distilled.semantics[0]).toMatchObject({
      superseded: false,
      updatedAt: '2026-12-16T12:00:00.000Z',
      provenance: {
        source: 'work-memory', id: 'observation-1', taskId: 'task-7',
        derivedFrom: [{ source: 'tool-result', taskId: 'task-7', episodeId: 'episode-2' }],
      },
    })
  })
})
