import type { Dispatch, SetStateAction } from 'react'
import { Check, ChevronDown, Copy, Loader2, Send, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { DURATIONS } from './script-parser'
import type { ScriptStudioProps } from './types'

type ScriptStudioFooterProps = Pick<
  ScriptStudioProps,
  'episode' | 'onSaveDraft' | 'generating' | 'saving' | 'onGenerate'
> & {
  answer: string | null
  copied: boolean
  handleCopyAnswer: () => Promise<void>
  setAnswer: (answer: string | null) => void
  question: string
  setQuestion: Dispatch<SetStateAction<string>>
  chatting: boolean
  handleAsk: () => Promise<void>
  hasScript: boolean
  lastDuration: string
  setLastDuration: Dispatch<SetStateAction<string>>
}

export function ScriptStudioFooter({
  episode,
  onSaveDraft,
  generating,
  saving,
  onGenerate,
  answer,
  copied,
  handleCopyAnswer,
  setAnswer,
  question,
  setQuestion,
  chatting,
  handleAsk,
  hasScript,
  lastDuration,
  setLastDuration,
}: ScriptStudioFooterProps) {
  return (
    <footer className="shrink-0 border-t border-neutral-800/70 bg-neutral-950/90 px-3 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <p className="hidden shrink-0 text-xs text-neutral-500 sm:block">可手动在剧本正文中编辑修改</p>

        {/* Chat */}
        <div className="relative min-w-0 flex-1">
          {answer !== null && (
            <div className="absolute bottom-full left-0 z-10 mb-2 max-h-64 w-[420px] max-w-[calc(100vw-3rem)] overflow-y-auto whitespace-pre-wrap rounded-xl border border-neutral-800 bg-neutral-900 p-4 text-xs leading-5 text-neutral-300 shadow-xl [scrollbar-width:thin]">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-wider text-lime-300/90">
                  AI 助手
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void handleCopyAnswer()}
                    aria-label="复制回答"
                    className="flex size-6 items-center justify-center rounded-md text-neutral-500 transition-colors hover:bg-neutral-800 hover:text-neutral-200"
                  >
                    {copied ? <Check className="size-3.5 text-lime-300" /> : <Copy className="size-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnswer(null)}
                    aria-label="关闭"
                    className="flex size-6 items-center justify-center rounded-md text-neutral-500 transition-colors hover:bg-neutral-800 hover:text-neutral-200"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              </div>
              {answer}
            </div>
          )}
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                void handleAsk()
              }
            }}
            placeholder="问问当前剧本、角色或分镜..."
            aria-label="向 AI 助手提问"
            className="w-full rounded-full border border-neutral-800 bg-neutral-900/70 px-4 py-2 pr-10 text-sm text-neutral-200 outline-none transition-colors placeholder:text-neutral-600 focus:border-lime-300/50"
          />
          <button
            type="button"
            onClick={() => void handleAsk()}
            disabled={!question.trim() || chatting || !episode}
            aria-label="发送"
            className="absolute right-1.5 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full bg-lime-300 text-neutral-950 transition-colors hover:bg-lime-200 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {chatting ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
          </button>
        </div>

        {/* Actions */}
        <div className="ml-auto flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => void onSaveDraft()}
            disabled={saving}
            className="gap-1.5 border-neutral-700 bg-transparent text-neutral-200 hover:bg-neutral-800 hover:text-neutral-100"
          >
            {saving && <Loader2 className="size-3.5 animate-spin" />}
            保存草稿
          </Button>
          <div className="flex items-center">
            <Button
              onClick={() => void onGenerate({ duration: lastDuration, instruction: '' })}
              disabled={generating}
              className="gap-1.5 rounded-r-none bg-lime-300 pr-3 font-medium text-neutral-950 hover:bg-lime-200"
            >
              {generating ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  生成中
                </>
              ) : hasScript ? (
                '重新确认剧本'
              ) : (
                '生成剧本'
              )}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  disabled={generating}
                  aria-label="选择目标时长"
                  className="rounded-l-none border-l border-neutral-950/30 bg-lime-300 px-1.5 text-neutral-950 hover:bg-lime-200"
                >
                  <ChevronDown className="size-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="border-neutral-800 bg-neutral-900 text-neutral-200">
                <DropdownMenuLabel className="text-xs font-normal text-neutral-500">目标时长</DropdownMenuLabel>
                {DURATIONS.map((d) => (
                  <DropdownMenuItem
                    key={d.value}
                    className={cn(
                      'gap-2 text-xs focus:bg-neutral-800 focus:text-neutral-100',
                      d.value === lastDuration && 'text-lime-300'
                    )}
                    onClick={() => {
                      setLastDuration(d.value)
                      void onGenerate({ duration: d.value, instruction: '' })
                    }}
                  >
                    {d.value === lastDuration ? <Check className="size-3" /> : <span className="size-3" />}
                    {d.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>
    </footer>
  )
}
