import { describe, expect, it } from 'vitest'
import type { Query } from '@anthropic-ai/claude-agent-sdk'
import { ClaudeAgentEngine, extractorAgent, type AgentEvent } from '../packages/agent-core/src'

describe('agent-core Claude engine adapter', () => {
  it('maps SDK messages and validates output without network access', async () => {
    const queryFn = (() => (async function* () {
      yield { type: 'assistant', message: { content: [
        { type: 'thinking', thinking: '提取资产' },
        { type: 'tool_use', id: 'call-1', name: 'read_script', input: { episode: 1 } },
        { type: 'text', text: '正在分析。' },
      ] } }
      yield { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'call-1', content: '已读取' }] } }
      yield { type: 'result', subtype: 'success', result: JSON.stringify({ characters: [], scenes: [] }), total_cost_usd: 0.01, num_turns: 2 }
    })()) as unknown as (params: { prompt: string; options?: any }) => Query
    const engine = new ClaudeAgentEngine(queryFn)
    const events: AgentEvent[] = []
    for await (const event of engine.runAgent({ agent: extractorAgent, prompt: '剧本', apiKey: 'test-key', baseUrl: 'https://example.invalid', maxTurns: 3, maxBudgetUsd: 1 })) events.push(event)
    expect(events.map(event => event.type)).toEqual(['thinking', 'tool_call', 'text', 'tool_result', 'result'])
    expect(events[1]).toMatchObject({ id: 'call-1', name: 'read_script', arguments: { episode: 1 } })
    expect(events.at(-1)).toMatchObject({ type: 'result', value: { characters: [], scenes: [] }, costUsd: 0.01 })
  })

  it('emits an error when output violates the extractor contract', async () => {
    const queryFn = (() => (async function* () { yield { type: 'result', subtype: 'success', result: '{"characters":[],"scenes":[{"location":"x"}]}' } })()) as unknown as (params: { prompt: string; options?: any }) => Query
    const events: AgentEvent[] = []
    for await (const event of new ClaudeAgentEngine(queryFn).runAgent({ agent: extractorAgent, prompt: '剧本' })) events.push(event)
    expect(events.at(-1)?.type).toBe('error')
  })
})
