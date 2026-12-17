import { ScrollArea } from '@/components/ui/scroll-area'
import { cn } from '@/lib/utils'
import type { ParsedScene } from './types'

export function ScriptStudioOutline({
  scenes,
  activeIdx,
  scriptContent,
  handleSceneClick,
}: {
  scenes: ParsedScene[]
  activeIdx: number
  scriptContent: string
  handleSceneClick: (idx: number) => void
}) {
  return (
    <aside className="hidden w-[22rem] shrink-0 flex-col border-r border-neutral-800/70 lg:flex">
      <div className="flex shrink-0 items-center justify-between px-3 pb-2 pt-3">
        <h2 className="text-sm font-semibold text-neutral-100">分场大纲</h2>
        <span className="rounded-full border border-neutral-800 bg-neutral-900/60 px-2 py-0.5 text-[11px] text-neutral-400">
          {scenes.length} 场
        </span>
      </div>
      <ScrollArea
        className="min-h-0 flex-1 [&_[data-slot=scroll-area-scrollbar]]:w-2 [&_[data-slot=scroll-area-thumb]]:bg-neutral-700/60"
      >
        <div className="space-y-1 px-2 pb-2 pt-1">
          {scenes.length === 0 ? (
            <div className="px-2 py-8 text-center text-xs leading-5 text-neutral-600">
              生成剧本后，这里会展示分场大纲
            </div>
          ) : (
            scenes.map((s, i) => {
              const active = i === activeIdx
              return (
                <button
                  key={`${s.label}-${i}`}
                  type="button"
                  onClick={() => handleSceneClick(i)}
                  aria-current={active || undefined}
                  className={cn(
                    'w-full cursor-pointer rounded-md border px-2.5 py-2 text-left text-xs transition-colors',
                    active
                      ? 'border-lime-300/70 bg-lime-300/5 text-lime-200'
                      : 'border-neutral-800 bg-neutral-900/40 text-neutral-300 hover:border-neutral-600'
                  )}
                >
                  <span className="block truncate">
                    <span className="font-medium">{s.label}</span>
                    <span className="mx-1.5">{s.name}</span>
                    <span className={active ? 'text-lime-300/60' : 'text-neutral-500'}>{s.time}</span>
                  </span>
                </button>
              )
            })
          )}
        </div>
      </ScrollArea>
      <div className="shrink-0 border-t border-neutral-800/70 px-3 py-2 text-xs text-neutral-500">
        {scenes.length} 个场次 · {scriptContent.length} 字
      </div>
    </aside>
  )
}
