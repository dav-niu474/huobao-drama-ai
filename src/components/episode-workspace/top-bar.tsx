import type { ReactNode } from 'react'
import {
  ArrowLeft, Loader2, Check, ChevronRight, ChevronLeft, ChevronDown,
  Lock, LockOpen, ListOrdered, BookOpenText, Globe, Bot, Clapperboard, Film, LayoutGrid, Settings2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'
import { UserMenu } from '@/components/user-menu'
import { AgentCorePanel } from '@/components/agent-core-panel'
import type { MainTab, PendingNav } from './types'
import type { Episode, EpisodeDetail } from '@/lib/store'

const EP_RENDER_LIMIT = 80

export const MAIN_TABS: Array<{ key: MainTab; label: string; icon: ReactNode }> = [
  { key: 'script', label: '剧本', icon: <BookOpenText className="size-3.5" /> },
  { key: 'settings', label: '设定', icon: <Settings2 className="size-3.5" /> },
  { key: 'storyboard', label: '分镜', icon: <LayoutGrid className="size-3.5" /> },
  { key: 'studio', label: '画布', icon: <Film className="size-3.5" /> },
  { key: 'film', label: '短片', icon: <Clapperboard className="size-3.5" /> },
]

export interface EpisodeWorkspaceTopBarProps {
  selectedDramaId?: string | null
  selectedEpisodeId?: string | null
  dramaTitle: string
  episodeTitle: string
  episode: EpisodeDetail | null
  sortedEpisodes: Episode[]
  filteredEpisodes: Episode[]
  prevEpisode: Episode | null
  nextEpisode: Episode | null
  switchingEpisode: boolean
  epQuery: string
  setEpQuery: (value: string) => void
  handleSwitchEpisode: (id: string) => void
  requestNav: (nav: PendingNav) => void
  renumbering: boolean
  hasNumberingGaps: boolean
  handleRenumber: () => void
  mainTab: MainTab
  setMainTab: (tab: MainTab) => void
  tabDone: (tab: MainTab) => boolean
  agentOpen: boolean
  setAgentOpen: (open: boolean) => void
  isConfigLocked: boolean
  handleUnlockConfig: () => void
  handleLockConfig: () => void
}

export function EpisodeWorkspaceTopBar(props: EpisodeWorkspaceTopBarProps) {
  const {
    selectedDramaId, selectedEpisodeId, dramaTitle, episodeTitle, episode, sortedEpisodes, filteredEpisodes,
    prevEpisode, nextEpisode, switchingEpisode, epQuery, setEpQuery, handleSwitchEpisode, requestNav,
    renumbering, handleRenumber, hasNumberingGaps, mainTab, setMainTab, tabDone, agentOpen, setAgentOpen, isConfigLocked,
    handleUnlockConfig, handleLockConfig,
  } = props

  return (
      <header className="flex-shrink-0 border-b border-neutral-800/70 bg-neutral-950/90 backdrop-blur-md z-10">
        <div className="flex items-center gap-2 px-3 py-2 flex-wrap">
          {/* 返回 + 项目名 */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => selectedDramaId && requestNav({ type: 'project' })}
            className="text-neutral-400 hover:text-neutral-100 hover:bg-neutral-900 -ml-2 gap-1"
          >
            <ArrowLeft className="size-4" />
            <span className="hidden md:inline max-w-32 truncate">{dramaTitle}</span>
          </Button>

          {/* 从小说分集（顶栏快捷入口，任何 Tab 可用） */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => requestNav({ type: 'split' })}
            disabled={!selectedDramaId}
            className="h-8 gap-1.5 text-neutral-400 hover:bg-neutral-900 hover:text-lime-300 -ml-1 shrink-0 px-2"
            title="从小说分集导入"
          >
            <BookOpenText className="size-3.5" />
            <span className="hidden lg:inline text-xs">从小说分集</span>
          </Button>

          {/* 剧集选择器：上下集、搜索与整理集号 */}
          <Button variant="ghost" size="sm" aria-label="上一集" disabled={!prevEpisode || switchingEpisode} onClick={() => prevEpisode && handleSwitchEpisode(prevEpisode.id)}><ChevronLeft className="size-4" /></Button>
          <DropdownMenu onOpenChange={open => { if (!open) setEpQuery('') }}>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                disabled={switchingEpisode || sortedEpisodes.length === 0}
                className="h-8 gap-1.5 border-neutral-800 bg-neutral-900 text-neutral-200 hover:bg-neutral-800 hover:text-neutral-100 text-xs max-w-44"
              >
                {switchingEpisode ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Badge className="bg-lime-300/15 text-lime-300 border-0 text-[10px] px-1.5 h-4 shrink-0">
                    第{episode?.episodeNumber ?? '-'}集
                  </Badge>
                )}
                <span className="truncate">{episodeTitle}</span>
                <ChevronDown className="size-3.5 text-neutral-500 shrink-0" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-72 max-h-96 overflow-y-auto bg-neutral-900 border-neutral-800">
              <div className="sticky top-0 z-10 bg-neutral-900 p-1.5" onKeyDown={e => e.stopPropagation()}><input value={epQuery} onChange={e => setEpQuery(e.target.value)} placeholder="搜索集号或标题…" aria-label="搜索剧集" className="h-8 w-full rounded-md border border-neutral-800 bg-neutral-950 px-2.5 text-xs text-neutral-200" /></div>
              {filteredEpisodes.slice(0, EP_RENDER_LIMIT).map((ep) => (
                <DropdownMenuItem
                  key={ep.id}
                  onClick={() => handleSwitchEpisode(ep.id)}
                  className={`gap-2 text-xs cursor-pointer ${
                    ep.id === selectedEpisodeId ? 'text-lime-300' : 'text-neutral-300'
                  }`}
                >
                  <span className="font-mono text-[10px] text-neutral-500 w-10 shrink-0">
                    EP{String(ep.episodeNumber).padStart(2, '0')}
                  </span>
                  <span className="truncate max-w-48">{ep.title || `第${ep.episodeNumber}集`}</span>
                  {ep.scriptStatus === 'completed' && (
                    <Check className="size-3 text-emerald-400 ml-auto shrink-0" />
                  )}
                  {ep.id === selectedEpisodeId && (
                    <span className="ml-auto size-1.5 rounded-full bg-lime-300 shrink-0" />
                  )}
                </DropdownMenuItem>
              ))}
              {filteredEpisodes.length > EP_RENDER_LIMIT && <div className="px-3 py-2 text-center text-xs text-neutral-500">已显示前 {EP_RENDER_LIMIT} 集，请输入关键词缩小范围</div>}
              {sortedEpisodes.length === 0 && (
                <div className="px-3 py-3 text-center">
                  <p className="mb-2 text-xs text-neutral-500">暂无剧集，从小说导入创建</p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => requestNav({ type: 'split' })}
                    disabled={!selectedDramaId}
                    className="h-7 gap-1 border-neutral-800 bg-transparent text-xs text-lime-300 hover:bg-neutral-800 hover:text-lime-200"
                  >
                    <BookOpenText className="size-3" />
                    从小说导入
                  </Button>
                </div>
              )}
              {filteredEpisodes.length === 0 && sortedEpisodes.length > 0 && <div className="px-3 py-3 text-center text-xs text-neutral-500">没有匹配的剧集</div>}
              {hasNumberingGaps && sortedEpisodes.length > 0 && <DropdownMenuItem disabled={renumbering} onClick={() => void handleRenumber()} className="text-amber-400">{renumbering ? <Loader2 className="size-3.5 animate-spin" /> : <ListOrdered className="size-3.5" />}整理集号为连续 1..{sortedEpisodes.length}</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="ghost" size="sm" aria-label="下一集" disabled={!nextEpisode || switchingEpisode} onClick={() => nextEpisode && handleSwitchEpisode(nextEpisode.id)}><ChevronRight className="size-4" /></Button>

          {/* 中央 Tab 组：剧本 — 设定 — 分镜 — 画布 — 短片（移动端换行居中） */}
          <div className="order-last w-full basis-full min-w-0 border-t border-neutral-800/60 pt-1.5">
            <div className="flex w-full items-center justify-stretch gap-1">
              {MAIN_TABS.map((tab, idx) => {
                const isActive = mainTab === tab.key
                const done = tabDone(tab.key)
                return (
                  <div key={tab.key} className="flex min-w-0 flex-1 items-center">
                    <button
                      onClick={() => setMainTab(tab.key)}
                      className={`flex min-w-0 flex-1 items-center justify-center gap-1 h-8 px-1.5 sm:gap-1.5 sm:px-3 rounded-md text-xs font-medium transition-colors ${
                        isActive
                          ? 'bg-neutral-800 text-neutral-100 shadow-sm ring-1 ring-neutral-700'
                          : 'text-neutral-500 hover:text-neutral-300 hover:bg-neutral-900/70'
                      }`}
                    >
                      {tab.icon}
                      <span className="truncate">{tab.label}</span>
                      <span
                        className={`size-1.5 rounded-full ${
                          done
                            ? 'bg-lime-300'
                            : isActive
                              ? 'bg-neutral-600'
                              : 'bg-neutral-800'
                        }`}
                      />
                    </button>
                  </div>
                )
              })}
            </div>
          </div>

          {/* 右侧：剧组 Agent + 锁定 + 用户 */}
          <div className="ml-auto flex items-center gap-1 shrink-0">
            <Sheet open={agentOpen} onOpenChange={setAgentOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2 gap-1.5 text-xs text-neutral-400 hover:bg-neutral-900 hover:text-lime-300"
                  title="打开剧组 Agent"
                >
                  <Bot className="size-3.5" />
                  <span className="hidden sm:inline">剧组Agent</span>
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-[min(92vw,560px)] sm:max-w-xl border-neutral-800 bg-neutral-950 p-0 text-neutral-200">
                <SheetHeader className="border-b border-neutral-800/70 px-5 py-4">
                  <SheetTitle className="text-neutral-100">剧组Agent</SheetTitle>
                  <SheetDescription className="text-neutral-400">跨流程助手，输入任务后手动运行。</SheetDescription>
                </SheetHeader>
                <div className="flex-1 overflow-auto p-4">
                  <AgentCorePanel dramaId={selectedDramaId ?? undefined} episodeId={selectedEpisodeId ?? undefined} />
                </div>
              </SheetContent>
            </Sheet>
            {episode?.globalAssetsImported && (
              <Badge variant="secondary" className="hidden lg:flex text-[10px] gap-1 bg-emerald-500/10 text-emerald-400 border-0">
                <Globe className="size-3" />
                全局素材已导入
              </Badge>
            )}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className={`h-8 px-2 gap-1.5 text-xs ${
                    isConfigLocked
                      ? 'text-amber-400 hover:text-amber-300 hover:bg-amber-500/10'
                      : 'text-neutral-500 hover:text-neutral-300 hover:bg-neutral-900'
                  }`}
                  onClick={isConfigLocked ? handleUnlockConfig : handleLockConfig}
                >
                  {isConfigLocked ? <Lock className="size-3.5" /> : <LockOpen className="size-3.5" />}
                  <span className="hidden md:inline">{isConfigLocked ? '已锁定' : '锁定模型'}</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={6}>
                {isConfigLocked ? '解锁后将使用全局默认模型' : '将当前模型配置锁定到本集'}
              </TooltipContent>
            </Tooltip>
            <UserMenu />
          </div>
        </div>
      </header>
    )
}
