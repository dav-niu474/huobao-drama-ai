export interface AgentEventLine {
  kind: 'thinking' | 'tool' | 'result' | 'error' | 'text'
  label: string
  detail?: string
  detailFormat?: 'markdown' | 'code'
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

function isJsonText(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return false
  try { JSON.parse(trimmed); return true } catch { return false }
}

export function reduceAgentEvents(events: AgentEvent[]): AgentEventView {
  const view: AgentEventView = { lines: [], status: events.length ? 'running' : 'idle' }
  for (const event of events) {
    switch (event.type) {
      case 'thinking': view.lines.push({ kind: 'thinking', label: '思考中', detail: detail(event.message), detailFormat: 'markdown' }); break
      case 'tool_call': view.lines.push({ kind: 'tool', label: '调用工具：' + String(event.name ?? '未知工具'), detail: detail(event.arguments), detailFormat: 'code' }); break
      case 'tool_result': view.lines.push({ kind: 'tool', label: (event.error ? '工具失败：' : '工具完成：') + String(event.name ?? ''), detail: detail(event.error ?? event.result), detailFormat: 'code' }); break
      case 'text': {
        const text = typeof event.text === 'string' ? event.text : undefined
        view.lines.push({ kind: 'text', label: '输出', detail: detail(event.text), detailFormat: text && isJsonText(text) ? 'code' : 'markdown' })
        break
      }
      case 'result':
        view.lines.push({ kind: 'result', label: '执行完成', detail: detail(event.value), detailFormat: typeof event.value === 'string' && !isJsonText(event.value) ? 'markdown' : 'code' })
        if (typeof event.costUsd === 'number') view.costUsd = event.costUsd
        if (typeof event.turns === 'number') view.turns = event.turns
        view.status = 'done'
        break
      case 'error': view.lines.push({ kind: 'error', label: '执行失败', detail: detail(event.error), detailFormat: 'code' }); view.status = 'error'; break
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
