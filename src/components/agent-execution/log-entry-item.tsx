'use client'

import { useState, type ReactNode } from 'react'
import { AlertCircle, Brain, Check, ChevronRight, FileText, Loader2, Play, Wrench } from 'lucide-react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { cn } from '@/lib/utils'
import type { AgentLogEntry } from './types'
import { formatDetails, formatTime, isJsonText, oneLine, TOOL_DISPLAY_NAMES, toolSummary } from './formatters'
import { MarkdownText } from '../markdown-text'

/** A compact, keyboard-accessible row. Details only mount on expansion. */
export function ExecutionRow({ icon, label, summary, meta, details, failed = false }: {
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

export function DetailText({ children }: { children: string }) {
  return <pre className="whitespace-pre-wrap break-words font-mono text-[11px] [overflow-wrap:anywhere]">{children}</pre>
}

export function LogEntryItem({ entry, result, isRunning, now, startTimestamp, hasResultSummary }: {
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
    : text && !(entry.type === 'completed' && hasResultSummary) ? () => isJsonText(text) ? <DetailText>{text}</DetailText> : <MarkdownText>{text}</MarkdownText> : undefined
  return <ExecutionRow icon={icon} label={labels[entry.type] || '记录'} summary={summary} failed={failed}
    meta={<>{step}<span>{thinking && entry.isStreamingThinking && isRunning ? '生成中' : '+' + formatTime(entry.timestamp - startTimestamp)}</span></>}
    details={details}
  />
}

