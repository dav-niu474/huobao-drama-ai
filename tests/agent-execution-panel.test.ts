import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { AgentExecutionPanel, type AgentExecutionPanelProps, type AgentLogEntry } from '@/components/agent-execution-panel'
import { buildExecutionRows } from '@/lib/agent-execution-view'
import { oneLine, stripMarkdown } from '@/components/agent-execution/formatters'

describe('markdown summaries', () => {
  it('removes Markdown decoration before truncating', () => {
    expect(stripMarkdown('## 场景 **完成**\n| 角色 | 场景 |\n| --- | --- |')).toContain('场景 完成')
    expect(oneLine('## 场景 **完成**')).toBe('场景 完成')
  })
})

const call = (id: string, stepNumber = 1, timestamp = 1000): AgentLogEntry => ({
  id, type: 'tool_call', message: '调用工具: save_script', timestamp, stepNumber,
  toolCall: { id, name: 'save_script', arguments: { content: 'PRIVATE_ARGUMENT_DETAIL' } },
})
const result = (id: string, stepNumber = 1, timestamp = 1150): AgentLogEntry => ({
  id, type: 'tool_result', message: '工具 save_script 执行成功: 已保存剧本', timestamp, stepNumber,
  toolResult: { name: 'save_script', result: { detail: 'PRIVATE_RESULT_DETAIL' } },
})
const render = (props: Partial<AgentExecutionPanelProps> = {}) => renderToStaticMarkup(createElement(AgentExecutionPanel, {
  agentType: 'script_writer', agentName: '剧本助手', isRunning: false, logs: [], defaultExpanded: true, ...props,
}))

describe('execution event pairing', () => {
  it('merges a tool call and its result without mutating the input logs', () => {
    const logs = Object.freeze([Object.freeze(call('a')), Object.freeze(result('b'))])
    const rows = buildExecutionRows([...logs])
    expect(rows).toEqual([{ entry: logs[0], result: logs[1] }])
  })

  it('consumes each response only once for repeated calls to the same tool', () => {
    const first = call('a')
    const second = call('b')
    const response = result('c')
    expect(buildExecutionRows([first, second, response])).toEqual([
      { entry: first, result: response }, { entry: second },
    ])
  })

  it('matches repeated tool names by step and keeps unmatched errors visible', () => {
    const first = call('a', 1)
    const second = call('b', 2)
    const response = result('c', 2)
    const error: AgentLogEntry = { ...result('d', 3), type: 'tool_error', toolResult: { name: 'save_script', error: '参数解析失败' } }
    expect(buildExecutionRows([first, second, response, error])).toEqual([
      { entry: first }, { entry: second, result: response }, { entry: error },
    ])
  })

  it('supports old events without step numbers and keeps unrelated results', () => {
    const request = { ...call('a'), stepNumber: undefined }
    const response = result('b')
    const orphan = { ...result('c'), toolResult: { name: 'read_script' } }
    expect(buildExecutionRows([request, response, orphan])).toEqual([
      { entry: request, result: response }, { entry: orphan },
    ])
  })
})

describe('execution panel rendering', () => {
  it('shows one tool row with its status and measured duration, hiding detailed data', () => {
    const html = render({ logs: [call('a'), result('b')] })
    expect(html.match(/展开保存剧本详情/g)).toHaveLength(1)
    expect(html).toContain('已保存剧本')
    expect(html).toContain('150ms')
    expect(html).toContain('成功')
    expect(html).not.toContain('PRIVATE_ARGUMENT_DETAIL')
    expect(html).not.toContain('PRIVATE_RESULT_DETAIL')
    expect(html).not.toContain('<pre')
  })

  it('shows a failed call in its original row with the error summary', () => {
    const failed: AgentLogEntry = { ...result('b'), type: 'tool_error', toolResult: { name: 'save_script', error: '保存失败，请重试' } }
    const html = render({ logs: [call('a'), failed] })
    expect(html.match(/展开保存剧本详情/g)).toHaveLength(1)
    expect(html).toContain('保存失败，请重试')
    expect(html).toContain('150ms')
    expect(html).not.toContain('工具失败')
  })

  it('does not leave an interrupted execution marked as running', () => {
    const html = render({ logs: [call('a')], isRunning: false })
    expect(html).toContain('未完成')
    expect(html).not.toContain('运行中')
  })

  it('shows thinking as a short summary, keeping the remaining text behind expansion', () => {
    const html = render({ logs: [{ id: 't', type: 'thinking', message: '步骤 2: 正在分析。'.repeat(30) + 'THINKING_DETAIL_TAIL', timestamp: 1000, stepNumber: 2 }] })
    expect(html).toContain('展开思考详情')
    expect(html).toContain('正在分析')
    expect(html).not.toContain('THINKING_DETAIL_TAIL')
    expect(html).not.toContain('<pre')
  })

  it('keeps a result summary visible when the execution log is collapsed', () => {
    const html = render({ defaultExpanded: false, resultText: '生成完成。'.repeat(40) + 'RESULT_DETAIL_TAIL', duration: 0 })
    expect(html).toContain('执行结果')
    expect(html).toContain('已完成')
    expect(html).toContain('0ms')
    expect(html).not.toContain('RESULT_DETAIL_TAIL')
    expect(html).not.toContain('执行步骤')
  })

  it('renders persisted extraction assets as expanded structured cards', () => {
    const html = render({
      agentType: 'extractor',
      resultText: '提取完成',
      structuredAssets: {
        characters: [{ id: 'c1', name: '林晚', role: '主角', gender: '女', age: '28岁', appearance: '短发' }],
        scenes: [{ id: 's1', location: '旧车站', timeOfDay: '夜晚', description: '冷清、潮湿' }],
        props: [{ id: 'p1', name: '怀表', category: '关键道具', description: '停在十点' }],
      },
    })
    expect(html).toContain('角色列表')
    expect(html).toContain('林晚')
    expect(html).toContain('短发')
    expect(html).toContain('场景列表')
    expect(html).toContain('旧车站')
    expect(html).toContain('道具列表')
    expect(html).toContain('怀表')
    expect(html).not.toContain('展开执行结果详情')
  })

  it('renders a matching top-level failure only once', () => {
    const html = render({ error: '请求被中断', logs: [{ id: 'e', type: 'error', message: '请求被中断', timestamp: 1000 }] })
    expect(html.match(/请求被中断/g)).toHaveLength(1)
  })
})
