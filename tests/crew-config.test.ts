import { describe, expect, it } from 'vitest'
import { CREW } from '../packages/agent-core/src/agents/crew'
import {
  defaultCrewConfig,
  exportCrewConfig,
  importCrewConfig,
  mergeWithDefaults,
} from '../src/lib/crew-config'

describe('CrewConfig', () => {
  it('provides a complete enabled one-click config for the current Crew', () => {
    const config = defaultCrewConfig()

    expect(config.mode).toBe('one-click')
    expect(config.providerChain.slice(0, 2)).toEqual(['agnes', 'edge-tts'])
    expect(Object.keys(config.agents).sort()).toEqual(CREW.map(agent => agent.id).sort())

    for (const agent of CREW) {
      const settings = config.agents[agent.id]
      expect(settings.enabled).toBe(true)
      expect(settings.temperature).toBeGreaterThanOrEqual(0)
      expect(settings.skills).toEqual(Object.fromEntries((agent.skills ?? []).map(skill => [skill, true])))
      expect(settings.tools).toEqual(Object.fromEntries((agent.tools ?? []).map(tool => [tool.name, true])))
    }
  })

  it('fills missing agents, skills and tools while retaining provided values', () => {
    const config = mergeWithDefaults({
      mode: 'tune',
      providerChain: ['agnes'],
      agents: {
        director: {
          enabled: false,
          model: 'custom-director-model',
          temperature: 1.25,
          skills: { consistency: false },
          tools: { estimate_cost: false },
        },
      },
    })

    expect(Object.keys(config.agents).sort()).toEqual(CREW.map(agent => agent.id).sort())
    expect(config.agents.director).toMatchObject({
      enabled: false,
      model: 'custom-director-model',
      temperature: 1.25,
      skills: { consistency: false, 'shot-language': true },
      tools: { estimate_cost: false, read_script: true },
    })
    expect(config.agents.writer.skills.consistency).toBe(true)
    expect(config.providerChain).toEqual(['agnes'])
  })

  it('round trips through JSON export and import', () => {
    const config = defaultCrewConfig()
    config.mode = 'tune'
    config.budgetUsd = 2.5
    config.agents.writer.model = 'writer-model'
    config.agents.writer.temperature = 0.4
    config.agents.writer.instructionsOverride = '保留人物动机。'
    config.agents.writer.skills.consistency = false

    expect(importCrewConfig(exportCrewConfig(config))).toEqual(config)
  })

  it('throws a Chinese error for invalid imports', () => {
    expect(() => importCrewConfig('{')).toThrow(/导入失败：.*JSON/)
    expect(() => importCrewConfig(JSON.stringify({
      mode: 'invalid', agents: {}, providerChain: [],
    }))).toThrow(/导入失败：.*mode/)
    expect(() => importCrewConfig(JSON.stringify({
      mode: 'tune', agents: { writer: { temperature: 3 } }, providerChain: [],
    }))).toThrow(/导入失败：.*温度/)
  })

  it('preserves fine-tuned values when switching modes', () => {
    const tuned = mergeWithDefaults({
      mode: 'tune',
      agents: {
        artist: {
          model: 'art-v2',
          temperature: 1.15,
          instructionsOverride: '保持服装颜色一致。',
          skills: { consistency: false },
          tools: { generate_image: false },
        },
      },
    })

    const expert = mergeWithDefaults({ ...tuned, mode: 'expert' })
    const backToTune = mergeWithDefaults({ ...expert, mode: 'tune' })
    expect(expert.agents.artist).toEqual(tuned.agents.artist)
    expect(backToTune.agents.artist).toEqual(tuned.agents.artist)
    expect(backToTune.mode).toBe('tune')
  })
})
