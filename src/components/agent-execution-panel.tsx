'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, ArrowDown, Brain, Check, ChevronDown, FileText, Loader2 } from 'lucide-react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { cn } from '@/lib/utils'
import { buildExecutionRows } from '@/lib/agent-execution-view'
import { DetailText, ExecutionRow, LogEntryItem } from './agent-execution/log-entry-item'
import { MarkdownText } from './markdown-text'
import { formatTime, isJsonText } from './agent-execution/formatters'
import type { AgentExecutionPanelProps } from './agent-execution/types'
export type { AgentExecutionPanelProps, AgentLogEntry } from './agent-execution/types'
export { useAgentExecution } from './agent-execution/use-agent-execution'

export function AgentExecutionPanel({
  agentType, agentName, isRunning, logs, resultText, duration,
  error, lastExecutedAt, defaultExpanded = false, structuredAssets,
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
  const hasStructuredAssets = !!(structuredAssets && (structuredAssets.characters?.length || structuredAssets.scenes?.length || structuredAssets.props?.length))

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
    {(resultText || hasStructuredAssets) && !failure && <div className="border-t border-border">
      {hasStructuredAssets ? <div className="space-y-4 p-3" aria-label="提取结果">
        {!!structuredAssets?.characters?.length && <section><h3 className="mb-2 text-xs font-semibold">角色列表 <span className="font-normal text-muted-foreground">{structuredAssets.characters.length}</span></h3><div className="grid gap-2 sm:grid-cols-2">{structuredAssets.characters.map((item) => <article key={item.id} className="rounded-md border border-border/70 bg-muted/20 p-2.5 text-xs"><div className="flex flex-wrap items-center gap-x-2"><strong className="text-sm">{item.name}</strong>{item.role && <span className="text-muted-foreground">{item.role}</span>}{item.gender && <span className="text-muted-foreground">{item.gender}</span>}{item.age && <span className="text-muted-foreground">{item.age}</span>}</div>{item.appearance && <p className="mt-1.5 leading-relaxed text-muted-foreground">{item.appearance}</p>}{item.personality && <p className="mt-1 leading-relaxed text-muted-foreground">性格：{item.personality}</p>}</article>)}</div></section>}
        {!!structuredAssets?.scenes?.length && <section><h3 className="mb-2 text-xs font-semibold">场景列表 <span className="font-normal text-muted-foreground">{structuredAssets.scenes.length}</span></h3><div className="grid gap-2 sm:grid-cols-2">{structuredAssets.scenes.map((item) => <article key={item.id} className="rounded-md border border-border/70 bg-muted/20 p-2.5 text-xs"><div className="flex flex-wrap items-center gap-x-2"><strong className="text-sm">{item.location}</strong>{item.timeOfDay && <span className="text-muted-foreground">{item.timeOfDay}</span>}</div>{item.description && <p className="mt-1.5 leading-relaxed text-muted-foreground">{item.description}</p>}</article>)}</div></section>}
        {!!structuredAssets?.props?.length && <section><h3 className="mb-2 text-xs font-semibold">道具列表 <span className="font-normal text-muted-foreground">{structuredAssets.props.length}</span></h3><div className="grid gap-2 sm:grid-cols-2">{structuredAssets.props.map((item) => <article key={item.id} className="rounded-md border border-border/70 bg-muted/20 p-2.5 text-xs"><div className="flex flex-wrap items-center gap-x-2"><strong className="text-sm">{item.name}</strong>{item.category && <span className="text-muted-foreground">{item.category}</span>}</div>{item.description && <p className="mt-1.5 leading-relaxed text-muted-foreground">{item.description}</p>}</article>)}</div></section>}
      </div> : <ExecutionRow icon={<FileText />} label="执行结果" summary={resultText!} details={() => isJsonText(resultText!) ? <DetailText children={resultText!} /> : <MarkdownText children={resultText!} />} />}
    </div>}
  </section>
}
