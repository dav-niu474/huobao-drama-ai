import { describe, expect, it } from 'vitest'
import { parseSseChunk, reduceAgentEvents } from '../src/lib/agent-event-view'

describe('reduceAgentEvents', () => {
  it('映射各类事件并记录成本与轮次', () => {
    const view = reduceAgentEvents([
      { type: 'thinking', message: '分析任务' },
      { type: 'tool_call', name: 'read_script', arguments: { episode: 1 } },
      { type: 'tool_result', name: 'read_script', result: '剧本内容' },
      { type: 'text', text: '开始创作' },
      { type: 'result', value: { ok: true }, costUsd: 0.012, turns: 3 },
    ])
    expect(view.lines.map(line => line.kind)).toEqual(['thinking', 'tool', 'tool', 'text', 'result'])
    expect(view.status).toBe('done')
    expect(view.costUsd).toBe(0.012)
    expect(view.turns).toBe(3)
  })

  it('初始为空闲，收到错误后进入错误态', () => {
    expect(reduceAgentEvents([]).status).toBe('idle')
    const view = reduceAgentEvents([{ type: 'error', error: '缺少 API Key' }])
    expect(view.status).toBe('error')
    expect(view.lines[0]).toMatchObject({ kind: 'error', detail: '缺少 API Key' })
  })

  it('保留自然语言 Markdown，同时把 JSON 输出作为代码文本标记', () => {
    const view = reduceAgentEvents([
      { type: 'thinking', message: '## 分析' },
      { type: 'text', text: '| 角色 | 场景 |' },
      { type: 'text', text: '{\"ok\":true}' },
    ])
    expect(view.lines.map(line => line.detailFormat)).toEqual(['markdown', 'markdown', 'code'])
  })
})

describe('parseSseChunk', () => {
  it('保留半包并与下一块拼接解析', () => {
    const first = parseSseChunk('', 'data: {"type":"think')
    expect(first.events).toEqual([])
    const second = parseSseChunk(first.rest, 'ing","message":"好"}\n\ndata: {"type":"result"}\n\n')
    expect(second.events).toEqual([{ type: 'thinking', message: '好' }, { type: 'result' }])
    expect(second.rest).toBe('')
  })
})
