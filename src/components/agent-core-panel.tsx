'use client'

import { useState } from 'react'
import { CREW } from '@starstage/agent-core/crew'
import { parseSseChunk, reduceAgentEvents, type AgentEventLine } from '@/lib/agent-event-view'
import { MarkdownText } from '@/components/markdown-text'
import { oneLine } from '@/components/agent-execution/formatters'

export interface AgentCorePanelProps { dramaId?: string; episodeId?: string }

function friendlyError(line: AgentEventLine): string {
  const text = line.detail ?? '执行失败'
  return /api.?key|密钥|未配置|provider/i.test(text) ? '尚未配置可用的模型 API Key，请前往设置页完成配置。' : text
}

export function AgentCorePanel({ dramaId, episodeId }: AgentCorePanelProps) {
  const [agentId, setAgentId] = useState<string>(CREW[0].id)
  const [prompt, setPrompt] = useState('')
  const [events, setEvents] = useState<Record<string, unknown>[]>([])
  const [running, setRunning] = useState(false)
  const [controller, setController] = useState<AbortController | null>(null)
  const view = reduceAgentEvents(events as never[])

  async function run() {
    if (!prompt.trim() || running) return
    const abort = new AbortController()
    setController(abort); setEvents([]); setRunning(true)
    try {
      const response = await fetch('/api/agent-core/run', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: abort.signal,
        body: JSON.stringify({ agentId, prompt: prompt.trim(), dramaId, episodeId }),
      })
      if (!response.ok || !response.body) {
        let message = '请求失败（' + response.status + '）'
        try { message = (await response.json()).error ?? message } catch { /* use status */ }
        setEvents([{ type: 'error', error: message }]); return
      }
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        const parsed = parseSseChunk(buffer, decoder.decode(value, { stream: true }))
        buffer = parsed.rest
        if (parsed.events.length) setEvents(previous => [...previous, ...parsed.events])
      }
      const tail = parseSseChunk(buffer, decoder.decode())
      if (tail.events.length) setEvents(previous => [...previous, ...tail.events])
    } catch (error) {
      if (!abort.signal.aborted) setEvents([{ type: 'error', error: error instanceof Error ? error.message : String(error) }])
    } finally { setRunning(false); setController(null) }
  }

  return <section className="space-y-3 rounded-lg border p-3 text-sm" aria-label="新引擎 Agent 执行面板">
    <div className="flex flex-wrap gap-2">
      <select aria-label="选择 Agent" value={agentId} onChange={event => setAgentId(event.target.value)} disabled={running} className="rounded-md border bg-background px-2 py-1.5">
        {CREW.map(agent => <option key={agent.id} value={agent.id}>{agent.role}</option>)}
      </select>
      <button type="button" onClick={run} disabled={running || !prompt.trim()} className="rounded-md bg-primary px-3 py-1.5 text-primary-foreground disabled:opacity-50">运行</button>
      {running && <button type="button" onClick={() => controller?.abort()} className="rounded-md border px-3 py-1.5">停止</button>}
      {(view.costUsd !== undefined || view.turns !== undefined) && <span className="self-center text-xs text-muted-foreground">{view.costUsd !== undefined ? '成本 $' + view.costUsd.toFixed(4) : ''}{view.costUsd !== undefined && view.turns !== undefined ? ' · ' : ''}{view.turns !== undefined ? view.turns + ' 轮' : ''}</span>}
    </div>
    <textarea aria-label="提示词" value={prompt} onChange={event => setPrompt(event.target.value)} rows={3} placeholder="输入要交给 Agent 的任务…" className="w-full resize-y rounded-md border bg-background p-2" />
    <div aria-live="polite" className="max-h-64 space-y-1 overflow-y-auto">
      {view.lines.map((line, index) => <details key={index} className="group rounded border-b px-2 py-1.5 text-xs">
        <summary className={line.kind === 'error' ? 'cursor-pointer text-destructive' : 'cursor-pointer'}>{line.label}{line.kind === 'error' && /API Key|设置页/.test(friendlyError(line)) ? '：' + friendlyError(line) + ' ' : line.detail ? '：' + oneLine(line.detail).slice(0, 140) : ''}{line.kind === 'error' && /API Key|设置页/.test(friendlyError(line)) && <span>（在左侧导航打开设置）</span>}</summary>
        {line.detail && (line.detailFormat === 'markdown' ? <div className="mt-2"><MarkdownText>{line.kind === 'error' ? friendlyError(line) : line.detail}</MarkdownText></div> : <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-[11px] text-muted-foreground">{line.kind === 'error' ? friendlyError(line) : line.detail}</pre>)}
      </details>)}
    </div>
  </section>
}
