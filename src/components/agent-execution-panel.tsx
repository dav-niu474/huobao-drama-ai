'use client'

import { useState, useEffect, useRef, useMemo, type ReactNode } from 'react'
import {
  Loader2, Check, ChevronDown, ChevronRight, Wrench, Brain,
  AlertCircle, Play, FileText, ArrowDown,
} from 'lucide-react'
import {
  Collapsible, CollapsibleTrigger, CollapsibleContent,
} from '@/components/ui/collapsible'
import { cn } from '@/lib/utils'
import { buildExecutionRows } from '@/lib/agent-execution-view'

export interface AgentLogEntry {
  id: string
  type: 'starting' | 'thinking' | 'tool_call' | 'tool_result' | 'tool_error' | 'text_output' | 'text_stream' | 'completed' | 'error'
  message: string
  timestamp: number
  stepNumber?: number
  toolCall?: {
    id: string
    name: string
    arguments: Record<string, unknown>
  }
  toolResult?: {
    name: string
    result?: unknown
    error?: string
  }
  textOutput?: string
  agentType?: string
  agentName?: string
  skillLoaded?: boolean
  duration?: number
  toolCalls?: unknown[]
  steps?: number
  /** Whether this is a streaming thinking entry that should be updated in place */
  isStreamingThinking?: boolean
}

export interface AgentExecutionPanelProps {
  /** Agent type identifier */
  agentType: string
  /** Agent display name */
  agentName: string
  /** Whether the agent is currently running */
  isRunning: boolean
  /** Log entries from SSE events */
  logs: AgentLogEntry[]
  /** Final result text */
  resultText?: string
  /** Total execution duration in ms */
  duration?: number
  /** Error message if any */
  error?: string | null
  /** Timestamp of the most recently completed execution restored from storage. */
  lastExecutedAt?: number
  /** Whether the panel is expanded by default */
  defaultExpanded?: boolean
}

const TOOL_DISPLAY_NAMES: Record<string, string> = {
  read_episode_script: '读取剧本', save_script: '保存剧本',
  read_script_for_extraction: '读取剧本（提取）',
  read_existing_characters: '查看已有角色', read_existing_scenes: '查看已有场景',
  save_characters: '保存角色', save_scenes: '保存场景',
  read_storyboard_context: '读取分镜上下文', save_storyboards: '保存分镜',
  update_storyboard: '更新分镜', get_characters: '获取角色列表',
  list_available_voices: '浏览音色库', assign_voice: '分配音色',
  read_characters: '读取角色', read_scenes: '读取场景', read_shots: '读取镜头',
  generate_character_prompt: '生成角色提示词', generate_scene_prompt: '生成场景提示词',
  generate_grid_prompt: '生成宫格提示词',
}

function formatTime(ms: number): string {
  const value = Math.max(0, ms)
  if (value < 1000) return Math.round(value) + 'ms'
  if (value < 60000) return (value / 1000).toFixed(1) + 's'
  const seconds = Math.floor(value / 1000)
  return Math.floor(seconds / 60) + 'm ' + seconds % 60 + 's'
}

function oneLine(text: string): string {
  const line = text.replace(/\s+/g, ' ').trim()
  return line.length > 160 ? line.slice(0, 160) + '…' : line
}

function formatDetails(value: unknown): string {
  if (typeof value === 'string') return value
  if (value === undefined) return '无返回内容'
  try {
    return JSON.stringify(value, null, 2) ?? String(value)
  } catch {
    return String(value)
  }
}

function toolSummary(entry: AgentLogEntry): string {
  if (entry.toolResult?.error) return entry.toolResult.error
  // SSE already includes a short, human-readable result summary.
  return entry.message.replace(/^工具\s+\S+\s+执行成功[:：]?\s*/, '') || '执行成功'
}

/** A compact, keyboard-accessible row. Details only mount on expansion. */
function ExecutionRow({ icon, label, summary, meta, details, failed = false }: {
  icon: ReactNode
  label: string
  summary: string
  meta?: ReactNode
  details?: () => ReactNode
  failed?: boolean
}) {
  const [open, setOpen] = useState(false)
  const content = <>
    <span aria-hidden="true" className={cn('flex size-4 shrink-0 items-center justify-center text-muted-foreground [&>svg]:size-3.5', failed && 'text-destructive')}>{icon}</span>
    <span className="max-w-[40%] shrink-0 truncate font-medium">{label}</span>
    <span className="min-w-0 flex-1 truncate text-muted-foreground">{oneLine(summary)}</span>
    {meta && <span className="flex shrink-0 items-center gap-2 text-[11px] text-muted-foreground tabular-nums">{meta}</span>}
    {details ? <ChevronRight aria-hidden="true" className={cn('size-3 shrink-0 text-muted-foreground transition-transform', open && 'rotate-90')} /> : <span className="size-3 shrink-0" />}
  </>
  const rowClass = 'flex min-h-8 w-full min-w-0 items-center gap-2 px-3 py-1.5 text-left text-xs'
  if (!details) return <div className={rowClass}>{content}</div>
  return <Collapsible open={open} onOpenChange={setOpen}>
    <CollapsibleTrigger asChild>
      <button type="button" aria-label={(open ? '收起' : '展开') + label + '详情'} className={cn(rowClass, 'transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring')}>{content}</button>
    </CollapsibleTrigger>
    <CollapsibleContent>
      {open && <div className="mx-3 mb-2 max-h-64 overflow-auto rounded-md bg-muted/50 px-3 py-2 text-xs leading-5">{details()}</div>}
    </CollapsibleContent>
  </Collapsible>
}

function DetailText({ children }: { children: string }) {
  return <pre className="whitespace-pre-wrap break-words font-mono text-[11px] [overflow-wrap:anywhere]">{children}</pre>
}

function LogEntryItem({ entry, result, isRunning, now, startTimestamp, hasResultSummary }: {
  entry: AgentLogEntry
  result?: AgentLogEntry
  isRunning: boolean
  now: number
  startTimestamp: number
  hasResultSummary: boolean
}) {
  const message = entry.message.replace(/^(?:步骤|Step)\s*\d+\s*[:：]\s*/i, '')
  const step = entry.stepNumber ? <span className="hidden sm:inline">步骤 {entry.stepNumber}</span> : null
  if (entry.type === 'tool_call' && entry.toolCall) {
    const call = entry.toolCall
    const failed = result?.type === 'tool_error' || !!result?.toolResult?.error
    const state = result ? (failed ? '失败' : '成功') : isRunning ? '运行中' : '未完成'
    const elapsed = result ? result.timestamp - entry.timestamp : isRunning ? Math.max(now, entry.timestamp) - entry.timestamp : undefined
    return <ExecutionRow
      icon={!result && isRunning ? <Loader2 className="animate-spin" /> : <Wrench />}
      label={TOOL_DISPLAY_NAMES[call.name] || call.name}
      summary={result ? toolSummary(result) : '等待工具返回'}
      failed={failed}
      meta={<><span className={cn(failed && 'text-destructive')}>{state}</span><span className="min-w-10 text-right">{elapsed === undefined ? '—' : formatTime(elapsed)}</span></>}
      details={() => <div className="space-y-2">
        <p className="font-medium">{call.name} · 调用参数</p>
        <DetailText>{formatDetails(call.arguments)}</DetailText>
        {result && <><p className="font-medium">{failed ? '错误详情' : '返回结果'}</p><DetailText>{formatDetails(result.toolResult?.error ?? result.toolResult?.result ?? result.message)}</DetailText></>}
      </div>}
    />
  }
  const thinking = entry.type === 'thinking' || entry.type === 'text_stream'
  const failed = entry.type === 'error' || entry.type === 'tool_error' || !!entry.toolResult?.error
  const labels: Record<AgentLogEntry['type'], string> = {
    starting: '启动', thinking: '思考', text_stream: '思考', tool_call: '工具',
    tool_result: '工具结果', tool_error: '工具失败', text_output: '输出', completed: '完成', error: '失败',
  }
  const text = entry.textOutput || message
  const summary = entry.toolResult ? toolSummary(entry) : entry.type === 'completed' ? message : text
  const icon = failed ? <AlertCircle /> : thinking ? <Brain /> : entry.type === 'starting' ? <Play /> : entry.type === 'completed' || entry.type === 'tool_result' ? <Check /> : <FileText />
  const details = entry.toolResult
    ? () => <DetailText>{formatDetails(entry.toolResult?.error ?? entry.toolResult?.result ?? entry.message)}</DetailText>
    : text && !(entry.type === 'completed' && hasResultSummary) ? () => <DetailText>{text}</DetailText> : undefined
  return <ExecutionRow icon={icon} label={labels[entry.type] || '记录'} summary={summary} failed={failed}
    meta={<>{step}<span>{thinking && entry.isStreamingThinking && isRunning ? '生成中' : '+' + formatTime(entry.timestamp - startTimestamp)}</span></>}
    details={details}
  />
}

export function AgentExecutionPanel({
  agentType, agentName, isRunning, logs, resultText, duration,
  error, lastExecutedAt, defaultExpanded = false,
}: AgentExecutionPanelProps) {
  const [expanded, setExpanded] = useState(defaultExpanded)
  const [autoScroll, setAutoScroll] = useState(true)
  const [now, setNow] = useState(0)
  const scrollRef = useRef<HTMLDivElement>(null)
  const rows = useMemo(() => buildExecutionRows(logs), [logs])
  const startTimestamp = logs[0]?.timestamp ?? 0
  const lastLog = logs[logs.length - 1]
  const failure = error || logs.findLast(entry => entry.type === 'error')?.message
  const completed = !isRunning && !failure && (!!resultText || lastLog?.type === 'completed')
  const status = isRunning ? '执行中' : failure ? '失败' : completed ? '已完成' : '待执行'
  const elapsed = isRunning && startTimestamp ? Math.max(now, lastLog?.timestamp ?? startTimestamp) - startTimestamp : duration
  const toolCount = logs.filter(entry => entry.type === 'tool_call').length
  const totalSteps = logs.reduce((max, entry) => Math.max(max, entry.stepNumber || 0), 0)
  const skillLoaded = logs.find(entry => entry.type === 'starting')?.skillLoaded
  const errorShownInLogs = rows.some(({ entry }) => entry.type === 'error' && entry.message === failure)

  useEffect(() => {
    if (!isRunning) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [isRunning])

  useEffect(() => {
    if (!expanded || !autoScroll) return
    const frame = requestAnimationFrame(() => {
      const viewport = scrollRef.current
      if (viewport) viewport.scrollTop = viewport.scrollHeight
    })
    return () => cancelAnimationFrame(frame)
  }, [logs, expanded, autoScroll])

  return <section aria-label={agentName + '执行记录'} data-agent-type={agentType} className="min-w-0 overflow-hidden rounded-lg border border-border bg-background text-foreground">
    <Collapsible open={expanded} onOpenChange={setExpanded}>
      <CollapsibleTrigger asChild>
        <button type="button" className="flex min-h-10 w-full items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
          {isRunning ? <Loader2 aria-hidden="true" className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
            : failure ? <AlertCircle aria-hidden="true" className="size-3.5 shrink-0 text-destructive" />
            : completed ? <Check aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
            : <Brain aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />}
          <span className="min-w-0 truncate text-xs font-semibold">{agentName}</span>
          <span role="status" className={cn('shrink-0 text-[11px] text-muted-foreground', failure && !isRunning && 'text-destructive')}>{status}</span>
          <span className="ml-auto flex shrink-0 items-center gap-3 text-[11px] text-muted-foreground tabular-nums">
            {toolCount > 0 && <span className="hidden sm:inline">{toolCount} 次工具</span>}
            {elapsed !== undefined && <span>{formatTime(elapsed)}</span>}
            <ChevronDown aria-hidden="true" className={cn('size-3.5 transition-transform', !expanded && '-rotate-90')} />
          </span>
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="border-t border-border">
          <div className="flex min-w-0 items-center gap-3 px-3 py-1.5 text-[10px] text-muted-foreground">
            <span className="truncate font-mono">{agentType}</span>
            {totalSteps > 0 && <span className="shrink-0">{totalSteps} 步</span>}
            {skillLoaded !== undefined && <span className="shrink-0" title={skillLoaded ? '已加载专业技能指南' : '未找到技能指南，使用基础提示词'}>{skillLoaded ? '技能已加载' : '技能未加载'}</span>}
            {!!lastExecutedAt && <time className="ml-auto truncate" dateTime={new Date(lastExecutedAt).toISOString()}>上次执行 {new Date(lastExecutedAt).toLocaleString()}</time>}
          </div>
          <div className="relative">
            <div ref={scrollRef} role="region" aria-label="执行步骤" tabIndex={0} onScroll={event => {
              const viewport = event.currentTarget
              setAutoScroll(viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 40)
            }} className="max-h-72 overflow-y-auto overscroll-contain focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
              <div className="divide-y divide-border/50">
                {rows.map(({ entry, result }) => <LogEntryItem key={entry.id} entry={entry} result={result} isRunning={isRunning} now={now} startTimestamp={startTimestamp} hasResultSummary={!!resultText} />)}
              </div>
              {logs.length === 0 && <p className="px-3 py-3 text-xs text-muted-foreground">{isRunning ? '正在连接 Agent…' : '等待 Agent 执行'}</p>}
            </div>
            {!autoScroll && logs.length > 0 && <button type="button" className="absolute right-3 bottom-2 flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-[11px] shadow-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => {
              const viewport = scrollRef.current
              if (viewport) viewport.scrollTop = viewport.scrollHeight
              setAutoScroll(true)
            }}><ArrowDown aria-hidden="true" className="size-3" />最新记录</button>}
          </div>
          {failure && !errorShownInLogs && <div className="border-t border-border"><ExecutionRow icon={<AlertCircle />} label="执行失败" summary={failure} failed details={() => <DetailText>{failure}</DetailText>} /></div>}
        </div>
      </CollapsibleContent>
    </Collapsible>
    {resultText && !failure && <div className="border-t border-border"><ExecutionRow icon={<FileText />} label="执行结果" summary={resultText} details={() => <DetailText>{resultText}</DetailText>} /></div>}
  </section>
}

// ── Hook: useAgentExecution ───────────────────────────────
// Manages the SSE stream connection and accumulates log entries

export function useAgentExecution(episodeId?: string) {
  const [logs, setLogs] = useState<Record<string, AgentLogEntry[]>>({})
  const [runningAgents, setRunningAgents] = useState<Set<string>>(new Set())
  const [resultTexts, setResultTexts] = useState<Record<string, string>>({})
  const [durations, setDurations] = useState<Record<string, number>>({})
  const [errors, setErrors] = useState<Record<string, string | null>>({})
  const [lastExecutedAt, setLastExecutedAt] = useState<Record<string, number>>({})
  const [hydratedEpisodeId, setHydratedEpisodeId] = useState<string | null>(null)
  const idCounter = useRef(0)

  useEffect(() => {
    if (!episodeId) return
    const restoredLogs: Record<string, AgentLogEntry[]> = {}
    const restoredResults: Record<string, string> = {}
    const restoredDurations: Record<string, number> = {}
    const restoredErrors: Record<string, string | null> = {}
    const restoredTimes: Record<string, number> = {}
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (!key?.startsWith(`agent-execution:${episodeId}:`)) continue
        const agentType = key.slice(`agent-execution:${episodeId}:`.length)
        const saved = JSON.parse(localStorage.getItem(key) || 'null')
        if (saved?.logs && Array.isArray(saved.logs)) {
          restoredLogs[agentType] = saved.logs
          restoredResults[agentType] = saved.resultText || ''
          restoredDurations[agentType] = saved.duration || 0
          restoredErrors[agentType] = saved.error || null
          restoredTimes[agentType] = saved.completedAt
        }
      }
    } catch { /* ignore unavailable or malformed local storage */ }
    setLogs(restoredLogs)
    setResultTexts(restoredResults)
    setDurations(restoredDurations)
    setErrors(restoredErrors)
    setLastExecutedAt(restoredTimes)
    setHydratedEpisodeId(episodeId)
  }, [episodeId])

  useEffect(() => {
    if (!episodeId || hydratedEpisodeId !== episodeId) return
    for (const [agentType, completedAt] of Object.entries(lastExecutedAt)) {
      if (runningAgents.has(agentType)) continue
      try {
        localStorage.setItem(`agent-execution:${episodeId}:${agentType}`, JSON.stringify({
          logs: logs[agentType] || [], resultText: resultTexts[agentType] || '',
          duration: durations[agentType] || 0, error: errors[agentType] || null, completedAt,
        }))
      } catch { /* ignore storage quota or privacy mode errors */ }
    }
  }, [episodeId, hydratedEpisodeId, lastExecutedAt, runningAgents, logs, resultTexts, durations, errors])

  const startAgent = async (
    agentType: string,
    episodeId: string,
    dramaId: string,
    message: string,
    options?: { model?: string }
  ): Promise<{ hadErrors: boolean; toolErrors: string[] }> => {
    // Track tool errors during execution
    const toolErrors: string[] = []
    let hadTopLevelError = false

    // Reset state for this agent
    setLogs(prev => ({ ...prev, [agentType]: [] }))
    setRunningAgents(prev => new Set(prev).add(agentType))
    setResultTexts(prev => ({ ...prev, [agentType]: '' }))
    setDurations(prev => ({ ...prev, [agentType]: 0 }))
    setErrors(prev => ({ ...prev, [agentType]: null }))

    try {
      const res = await fetch(`/api/agent/${agentType}/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ episodeId, dramaId, message, model: options?.model }),
      })

      if (!res.ok) {
        const text = await res.text().catch(() => 'Unknown error')
        setErrors(prev => ({ ...prev, [agentType]: `API ${res.status}: ${text}` }))
        setRunningAgents(prev => {
          const next = new Set(prev)
          next.delete(agentType)
          return next
        })
        return { hadErrors: true, toolErrors: [] }
      }

      const reader = res.body?.getReader()
      if (!reader) {
        setErrors(prev => ({ ...prev, [agentType]: 'No readable stream' }))
        setRunningAgents(prev => {
          const next = new Set(prev)
          next.delete(agentType)
          return next
        })
        return { hadErrors: true, toolErrors: [] }
      }

      const decoder = new TextDecoder()
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const event = JSON.parse(line.slice(6))
              const entryId = `log-${++idCounter.current}`

              const entry: AgentLogEntry = {
                id: entryId,
                type: event.type || event.step || 'unknown',
                message: event.message || '',
                timestamp: event.timestamp || Date.now(),
                stepNumber: event.stepNumber,
                toolCall: event.toolCall,
                toolResult: event.toolResult,
                textOutput: event.textOutput,
                agentType: event.agentType,
                agentName: event.agentName,
                skillLoaded: event.skillLoaded,
              }

              // ── Heartbeat / Streaming thinking handling ──
              // When we receive a "thinking" event that says "仍在生成中",
              // it's a heartbeat to keep the connection alive. We UPDATE
              // the last thinking entry's message instead of adding a new one.
              // For streaming thinking (actual content), we also update the
              // last thinking entry for the same step to show real-time progress.
              if (event.type === 'thinking') {
                const isHeartbeat = event.message?.includes('仍在生成中')
                const isInitialThink = event.message?.includes('正在思考')
                
                setLogs(prev => {
                  const currentLogs = prev[agentType] || []
                  // Find the last "thinking" or "text_stream" entry for this step
                  const lastThinkingIdx = [...currentLogs]
                    .reverse()
                    .findIndex(l => 
                      (l.type === 'thinking' || l.type === 'text_stream') && 
                      l.stepNumber === event.stepNumber
                    )

                  if (lastThinkingIdx !== -1) {
                    const realIdx = currentLogs.length - 1 - lastThinkingIdx
                    const existing = currentLogs[realIdx]
                    // Update the existing thinking entry:
                    // - For heartbeat: just update the message
                    // - For streaming content: update message and mark as streaming
                    const updated = [...currentLogs]
                    updated[realIdx] = { 
                      ...existing, 
                      message: event.message,
                      // If it's actual content (not heartbeat/initial), mark as streaming
                      isStreamingThinking: !isHeartbeat && !isInitialThink,
                      type: isHeartbeat ? existing.type : 'thinking',
                    }
                    return { ...prev, [agentType]: updated }
                  }
                  // No previous thinking found, add as new entry
                  return { ...prev, [agentType]: [...currentLogs, entry] }
                })
                // Don't process further — it's a thinking update
                continue
              }

              // Handle backward compatibility with old format (step field)
              if (!event.type && event.step) {
                entry.type = event.step
              }

              setLogs(prev => ({
                ...prev,
                [agentType]: [...(prev[agentType] || []), entry],
              }))

              // Handle completion
              if (entry.type === 'completed') {
                const resultText = event.textOutput || event.text || ''
                setResultTexts(prev => ({ ...prev, [agentType]: resultText }))
                if (event.duration) {
                  setDurations(prev => ({ ...prev, [agentType]: event.duration }))
                }
              }

              // Handle error
              if (entry.type === 'error') {
                setErrors(prev => ({ ...prev, [agentType]: event.message }))
                hadTopLevelError = true
              }

              // Track tool errors for caller to check
              if (entry.type === 'tool_error') {
                const errMsg = event.toolResult?.error || event.message || 'Unknown tool error'
                toolErrors.push(errMsg)
              }
            } catch {
              // ignore parse errors
            }
          }
        }
      }
    } catch (err) {
      hadTopLevelError = true
      setErrors(prev => ({
        ...prev,
        [agentType]: err instanceof Error ? err.message : String(err),
      }))
    } finally {
      setRunningAgents(prev => {
        const next = new Set(prev)
        next.delete(agentType)
        return next
      })
      const completedAt = Date.now()
      setLastExecutedAt(prev => ({ ...prev, [agentType]: completedAt }))
    }

    return { hadErrors: hadTopLevelError || toolErrors.length > 0, toolErrors }
  }

  const clearAgent = (agentType: string) => {
    setLogs(prev => {
      const next = { ...prev }
      delete next[agentType]
      return next
    })
    setResultTexts(prev => {
      const next = { ...prev }
      delete next[agentType]
      return next
    })
    setDurations(prev => {
      const next = { ...prev }
      delete next[agentType]
      return next
    })
    setErrors(prev => {
      const next = { ...prev }
      delete next[agentType]
      return next
    })
  }

  const isRunning = (agentType: string) => runningAgents.has(agentType)

  return {
    logs,
    runningAgents,
    resultTexts,
    durations,
    errors,
    lastExecutedAt,
    startAgent,
    clearAgent,
    isRunning,
  }
}
