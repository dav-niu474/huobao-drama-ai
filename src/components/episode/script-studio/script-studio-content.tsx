import { useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import { AlertCircle, BookOpenText, Check, ChevronDown, Eye, Loader2, PencilLine, RefreshCw, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { NovelImportCard } from '@/components/episode/novel-import-card'
import { DURATIONS } from './script-parser'
import type { ReadLine, ScriptStudioProps } from './types'

type ScriptStudioContentProps = Pick<
  ScriptStudioProps,
  | 'episodeLoading'
  | 'generating'
  | 'rawContent'
  | 'dramaId'
  | 'onNovelSplitDone'
  | 'onGoSettings'
  | 'onGenerate'
  | 'scriptContent'
  | 'onScriptContentChange'
> & {
  hasScript: boolean
  mode: 'read' | 'edit'
  setMode: Dispatch<SetStateAction<'read' | 'edit'>>
  duration: string
  setDuration: Dispatch<SetStateAction<string>>
  instruction: string
  setInstruction: Dispatch<SetStateAction<string>>
  bodyRef: MutableRefObject<HTMLDivElement | null>
  handleBodyScroll: () => void
  readLines: ReadLine[]
  sceneElRefs: MutableRefObject<Array<HTMLElement | null>>
}

export function ScriptStudioContent({
  episodeLoading,
  generating,
  rawContent,
  dramaId,
  onNovelSplitDone,
  onGoSettings,
  onGenerate,
  scriptContent,
  onScriptContentChange,
  hasScript,
  mode,
  setMode,
  duration,
  setDuration,
  instruction,
  setInstruction,
  bodyRef,
  handleBodyScroll,
  readLines,
  sceneElRefs,
}: ScriptStudioContentProps) {
  const [regenerateOpen, setRegenerateOpen] = useState(false)

  const renderReadLines = () => {
    sceneElRefs.current = []
    let sceneIdx = -1
    return readLines.map((l, idx) => {
      switch (l.kind) {
        case 'blank':
          return <div key={idx} aria-hidden className="h-3" />
        case 'scene-sep':
          return (
            <div key={idx} aria-hidden className="my-6 select-none text-center text-neutral-700">
              ※ ※ ※
            </div>
          )
        case 'minor-sep':
          return <div key={idx} aria-hidden className="my-3 border-t border-neutral-800/70" />
        case 'header': {
          sceneIdx += 1
          const sIdx = sceneIdx
          return (
            <div
              key={idx}
              id={`scene-${sIdx}`}
              ref={(el) => {
                sceneElRefs.current[sIdx] = el
              }}
              className="mt-6 scroll-mt-3 font-medium text-neutral-100 first:mt-0"
            >
              <span className="mr-2 text-lime-300">{l.label}</span>
              <span>{l.rest}</span>
            </div>
          )
        }
        case 'os':
          return <div key={idx} className="italic text-amber-200/70">{l.text}</div>
        case 'meta':
          return <div key={idx} className="text-[13px] text-neutral-500">{l.text}</div>
        case 'action':
          return <div key={idx} className="text-sky-200/80">{l.text}</div>
        case 'paren':
          return <div key={idx} className="text-[13px] italic text-neutral-500">{l.text}</div>
        case 'dialogue':
          return (
            <div key={idx}>
              <span className="text-neutral-400">
                {l.name}
                {l.colon}
              </span>
              <span className="text-neutral-200">{l.speech}</span>
            </div>
          )
        default:
          return <div key={idx} className="text-neutral-300">{l.text}</div>
      }
    })
  }

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center justify-between border-b border-neutral-800/70 px-4 py-2">
        <h2 className="text-sm font-semibold text-neutral-100">剧本正文</h2>
        {hasScript && (
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setMode((m) => (m === 'read' ? 'edit' : 'read'))}
              className="h-8 gap-1.5 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100"
            >
              {mode === 'read' ? <PencilLine className="size-3.5" /> : <Eye className="size-3.5" />}
              {mode === 'read' ? '编辑' : '预览'}
            </Button>
            <div className="flex items-center">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setRegenerateOpen(true)}
                disabled={generating}
                className="h-8 gap-1.5 rounded-r-none border-neutral-700 bg-transparent px-2.5 text-xs text-neutral-300 hover:bg-neutral-800 hover:text-neutral-100"
              >
                {generating ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
                重新生成
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={generating}
                    aria-label="选择目标时长"
                    className="h-8 rounded-l-none border-l-0 border-neutral-700 bg-transparent px-1.5 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100"
                  >
                    <ChevronDown className="size-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="border-neutral-800 bg-neutral-900 text-neutral-200">
                  <DropdownMenuLabel className="text-xs font-normal text-neutral-500">目标时长</DropdownMenuLabel>
                  {DURATIONS.map((d) => (
                    <DropdownMenuItem
                      key={d.value}
                      className="gap-2 text-xs focus:bg-neutral-800 focus:text-neutral-100"
                      onClick={() => setDuration(d.value)}
                    >
                      {d.value === duration ? <Check className="size-3 text-lime-300" /> : <span className="size-3" />}
                      {d.label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        )}
      </div>

      <Dialog open={regenerateOpen} onOpenChange={setRegenerateOpen}>
        <DialogContent className="border-neutral-800 bg-neutral-950 text-neutral-200 sm:max-w-md">
          <DialogHeader>
            <DialogTitle>确认重新生成剧本？</DialogTitle>
            <DialogDescription className="text-neutral-400">
              重新生成将覆盖当前剧本，未保存的修改会丢失。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRegenerateOpen(false)}>取消</Button>
            <Button
              variant="destructive"
              disabled={generating}
              onClick={() => {
                setRegenerateOpen(false)
                void onGenerate({ duration, instruction: '' })
              }}
            >
              {generating && <Loader2 className="size-3.5 animate-spin" />}
              重新生成
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {episodeLoading ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-4 pb-3 text-center">
          <Loader2 className="size-7 animate-spin text-lime-300" />
          <div className="text-sm text-neutral-200">正在加载剧本</div>
        </div>
      ) : generating ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-4 pb-3 text-center">
          <Loader2 className="size-7 animate-spin text-lime-300" />
          <div className="text-sm text-neutral-200">AI 正在生成本集剧本…</div>
          <div className="text-xs text-neutral-500">通常需要 30-90 秒</div>
        </div>
      ) : !hasScript && !rawContent.trim() && dramaId && onNovelSplitDone ? (
        // ── 新流程：本集无小说内容时，先内嵌导入小说（无需跳回项目页），
        //    分集完成后父级切到新第一集，rawContent 就绪即出现下方生成表单 ──
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3 [scrollbar-width:thin]">
          <div className="mx-auto flex w-full max-w-md flex-col items-center gap-5 py-8 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-lime-300/10 text-lime-300">
              <BookOpenText className="size-6" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-lg font-semibold text-neutral-100">导入小说，开始创作</h3>
              <p className="text-sm leading-6 text-neutral-400">
                粘贴或上传小说，按章节自动拆分为多集；导入后本页即可一键生成剧本
              </p>
            </div>
            <NovelImportCard dramaId={dramaId} onDone={onNovelSplitDone} />
            <button
              type="button"
              onClick={onGoSettings}
              className="text-xs text-neutral-500 underline-offset-4 transition-colors hover:text-lime-300 hover:underline"
            >
              前往设置检查 AI 模型配置 →
            </button>
          </div>
        </div>
      ) : !hasScript ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3 [scrollbar-width:thin]">
          <div className="mx-auto flex w-full max-w-md flex-col items-center gap-5 py-10 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-lime-300/10 text-lime-300">
              <BookOpenText className="size-6" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-lg font-semibold text-neutral-100">生成本集剧本</h3>
              <p className="text-sm leading-6 text-neutral-400">
                AI 将根据本集对应的小说章节（已按每集章节数拆分）自动创作剧本
              </p>
            </div>
            <div className="w-full space-y-4 text-left">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-neutral-400">目标时长</label>
                <Select value={duration} onValueChange={setDuration}>
                  <SelectTrigger className="w-full border-neutral-800 bg-neutral-900/70 text-neutral-200 hover:bg-neutral-900">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="border-neutral-800 bg-neutral-900 text-neutral-200">
                    {DURATIONS.map((d) => (
                      <SelectItem
                        key={d.value}
                        value={d.value}
                        className="focus:bg-neutral-800 focus:text-neutral-100"
                      >
                        {d.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-neutral-400">补充要求（可选）</label>
                <Textarea
                  value={instruction}
                  onChange={(e) => setInstruction(e.target.value)}
                  placeholder="例如：加强父子冲突，结尾留悬念…"
                  rows={3}
                  className="min-h-[80px] resize-none border-neutral-800 bg-neutral-900/70 text-sm text-neutral-200 placeholder:text-neutral-600 focus-visible:border-lime-300/50 focus-visible:ring-lime-300/20"
                />
              </div>
              <Button
                onClick={() => void onGenerate({ duration, instruction: instruction.trim() })}
                disabled={generating}
                className="h-10 w-full gap-2 bg-lime-300 font-medium text-neutral-950 hover:bg-lime-200"
              >
                <Sparkles className="size-4" />
                生成剧本
              </Button>
            </div>
            {!rawContent.trim() && (
              <div className="flex items-start gap-1.5 text-left text-xs leading-5 text-amber-200/80">
                <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                <span>尚未导入小说原文，请先返回项目页使用「从小说分集」导入</span>
              </div>
            )}
            <button
              type="button"
              onClick={onGoSettings}
              className="text-xs text-neutral-500 underline-offset-4 transition-colors hover:text-lime-300 hover:underline"
            >
              前往设置检查 AI 模型配置 →
            </button>
          </div>
        </div>
      ) : mode === 'edit' ? (
        <div className="min-h-0 flex-1 px-4 pb-3">
          <textarea
            value={scriptContent}
            onChange={(e) => onScriptContentChange(e.target.value)}
            spellCheck={false}
            aria-label="剧本正文编辑"
            className="block h-full min-h-[400px] w-full resize-none bg-transparent font-mono text-sm leading-7 text-neutral-200 focus:outline-none"
          />
        </div>
      ) : (
        <div
          ref={bodyRef}
          onScroll={handleBodyScroll}
          className="min-h-0 flex-1 overflow-y-auto px-4 pb-3 [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-neutral-700/60 [&::-webkit-scrollbar-track]:bg-transparent"
        >
          <div className="w-full max-w-3xl whitespace-pre-wrap pb-8 text-sm leading-7">
            {renderReadLines()}
          </div>
        </div>
      )}
    </section>
  )
}
