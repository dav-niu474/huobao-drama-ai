import { describe, expect, it } from 'vitest'
import { completenessLabel, filterActors, sortActors } from '../src/lib/actor-market'

const actors = [
  { name: '林夏', tags: ['悬疑'], ageRange: '25-30', completeness: { score: 88 }, updatedAt: '2026-02-01' },
  { name: '周野', tags: ['动作'], ageRange: '30-35', completeness: { score: 62 }, updatedAt: '2026-03-01' },
  { name: '顾宁', tags: ['悬疑'], ageRange: '20-25', completeness: { score: 96 }, updatedAt: '2026-01-01' },
]

describe('actor market helpers', () => {
  it('filters by keyword and tag without mutating the list', () => {
    expect(filterActors(actors, { q: '林', tag: '悬疑' }).map((actor) => actor.name)).toEqual(['林夏'])
    expect(filterActors(actors, { tag: '悬疑' })).toHaveLength(2)
    expect(actors).toHaveLength(3)
  })

  it('sorts by completeness and newest', () => {
    expect(sortActors(actors, 'completeness').map((actor) => actor.name)).toEqual(['顾宁', '林夏', '周野'])
    expect(sortActors(actors, 'newest').map((actor) => actor.name)).toEqual(['周野', '林夏', '顾宁'])
  })

  it('returns readable completeness labels', () => {
    expect(completenessLabel(96)).toBe('资料完整')
    expect(completenessLabel(70)).toBe('较为完整')
    expect(completenessLabel(40)).toBe('资料待完善')
    expect(completenessLabel(10)).toBe('资料不足')
  })
})
