export interface AgentEventLine {
  kind: 'thinking' | 'tool' | 'result' | 'error' | 'text'
  label: string
  detail?: string
}

export interface AgentEventView {
  lines: AgentEventLine[]
  status: 'idle' | 'running' | 'done' | 'error'
  costUsd?: number
  turns?: number
}

type AgentEvent = { type?: string; [key: string]: unknown }

function detail(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value === 'string') return value
  try { return JSON.stringify(value, null, 2) } catch { return String(value) }
}

export function reduceAgentEvents(events: AgentEvent[]): AgentEventView {
  const view: AgentEventView = { lines: [], status: events.length ? 'running' : 'idle' }
  for (const event of events) {
    switch (event.type) {
      case 'thinking': view.lines.push({ kind: 'thinking', label: '思考中', detail: detail(event.message) }); break
      case 'tool_call': view.lines.push({ kind: 'tool', label: '调用工具：' + String(event.name ?? '未知工具'), detail: detail(event.arguments) }); break
      case 'tool_result': view.lines.push({ kind: 'tool', label: (event.error ? '工具失败：' : '工具完成：') + String(event.name ?? ''), detail: detail(event.error ?? event.result) }); break
      case 'text': view.lines.push({ kind: 'text', label: '输出', detail: detail(event.text) }); break
      case 'result':
        view.lines.push({ kind: 'result', label: '执行完成', detail: detail(event.value) })
        if (typeof event.costUsd === 'number') view.costUsd = event.costUsd
        if (typeof event.turns === 'number') view.turns = event.turns
        view.status = 'done'
        break
      case 'error': view.lines.push({ kind: 'error', label: '执行失败', detail: detail(event.error) }); view.status = 'error'; break
    }
  }
  return view
}

export function parseSseChunk(buffer: string, chunk: string): { events: AgentEvent[]; rest: string } {
  const records = (buffer + chunk).split(/\r?\n\r?\n/)
  const rest = records.pop() ?? ''
  const events: AgentEvent[] = []
  for (const record of records) {
    const data = record.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).replace(/^ /, '')).join('\n')
    if (!data) continue
    try {
      const parsed: unknown = JSON.parse(data)
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) events.push(parsed as AgentEvent)
    } catch { /* Ignore malformed SSE records. */ }
  }
  return { events, rest }
}
