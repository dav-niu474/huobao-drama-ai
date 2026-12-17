'use client'

import { useScriptWorkbench } from '@/components/script-workbench/use-script-workbench'
import { SourceStep } from '@/components/script-workbench/sourceStep'
import { ConfigStep } from '@/components/script-workbench/configStep'
import { ScriptsStep } from '@/components/script-workbench/scriptsStep'
import { EmptyState, StatusDot } from '@/components/script-workbench/shared'
import { PIPELINE_STEPS, type TabKey } from '@/components/script-workbench/pipeline'
import type { ChapterInfo, EpisodeStatus, ParsedContent } from '@/components/script-workbench/types'
import { useAppStore } from '@/lib/store'
import { api, type Novel } from '@/lib/api'
import { useToast } from '@/hooks/use-toast'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select'
import {
  BookOpen,
  FileText,
  Loader2,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Clapperboard,
  Sparkles,
  Brain,
  Play,
  RotateCcw,
  FileUp,
  Settings,
  RefreshCw,
  Zap,
  Eye,
  Globe,
  X,
  Trash2,
} from 'lucide-react'

// ════════════════════════════════════════════════════════════
// Main Component — 彻底重写 v7
//
// ★★★ 核心修复 ★★★
//
//   1. 完全不使用 Radix Tabs / AnimatePresence / framer-motion
//      之前：Radix TabsContent 用 absolute inset-0 堆叠
//      所有 TabsContent 同时存在于 DOM，靠 hidden 属性切换
//      当 React 重渲染时，hidden 属性可能短暂失效
//      导致多个 TabsContent 同时可见 → 页面重叠
//
//   2. 现在只有一个 tab 内容在 DOM 中
//      用简单的 {activeTab === 'source' && ...} 条件渲染
//      切换 tab 时，旧内容完全卸载，新内容才挂载
//      不可能有任何重叠
//
//   3. 不用 absolute 定位，用正常的 flex 布局
//   4. 不用 h-screen，用 h-full 填满父容器
//   5. 三栏布局：Left | Center | Right 是兄弟节点
//   6. P0：不显示"片段N"，直接显示原文集数标题
// ════════════════════════════════════════════════════════════

export function ScriptWorkbench() {
  const workbench = useScriptWorkbench()
  const { novel, setNovel, chapters, setChapters, parsedContent, setParsedContent, episodes, setEpisodes, dataReady, setDataReady, leftOpen, setLeftOpen, selectedChapterIdx, setSelectedChapterIdx, activeTab, setActiveTab, generatingSkeleton, setGeneratingSkeleton, generatingStrategy, setGeneratingStrategy, generatingScripts, setGeneratingScripts, generationProgress, setGenerationProgress, episodeCount, setEpisodeCount, episodeRangeStart, setEpisodeRangeStart, episodeRangeEnd, setEpisodeRangeEnd, targetDuration, setTargetDuration, genreStyle, setGenreStyle, targetPlatform, setTargetPlatform, extractingEvents, setExtractingEvents, eventsData, setEventsData, uploading, setUploading, parsing, setParsing, parseProgress, setParseProgress, reparsing, setReparsing, inputMode, setInputMode, pastedText, setPastedText, pastedTitle, setPastedTitle, submittingPaste, setSubmittingPaste, skeletonEdit, setSkeletonEdit, strategyEdit, setStrategyEdit, editingSkeleton, setEditingSkeleton, editingStrategy, setEditingStrategy, expandedEpisode, setExpandedEpisode, episodeScripts, setEpisodeScripts, chapterSearch, setChapterSearch, deletingNovel, setDeletingNovel, regeneratingEp, setRegeneratingEp, savingSkeleton, setSavingSkeleton, savingStrategy, setSavingStrategy, selectedDramaId, navigateToProject, navigateToEpisode, currentDrama, toastRef, fileInputRef, mountedRef, selectedDramaIdRef, novelIdRef, isGenerating, selectedChapter, completedEpisodes, totalEpisodes, progressPercent, GENERIC_TITLE_PATTERNS, cleanChapterTitle, displayChapters, filteredChapters, getEpisodeDisplayTitle, loadNovelData, loadScriptStatus, loadedDramaIdRef, handleFileUpload, handleFileSelect, handlePasteSubmit, handleReparse, handleExtractEvents, handleGenerateSkeleton, handleGenerateStrategy, handleGenerateScripts, handleGenerateAll, handleViewEpisodeScript, handleChapterClick, handlePrevStep, canAdvance, handleNextStep, stepPrimaryAction, handleSaveSkeleton, handleSaveStrategy, handleRegenerateEpisode, handleDeleteNovel, toast } = workbench

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-background">
      {/* ── Header — matches project-detail style ── */}
      <header className="shrink-0 border-b border-border/50 bg-background/80 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => selectedDramaId && navigateToProject(selectedDramaId)}
              className="text-muted-foreground hover:text-foreground -ml-2 gap-1"
            >
              <ChevronLeft className="size-4" />
              <span className="hidden sm:inline truncate max-w-[160px]">{currentDrama?.title || '项目'}</span>
            </Button>
            <ChevronRight className="size-3.5 text-muted-foreground/40 shrink-0" />
            <div className="flex items-center gap-1.5 shrink-0">
              <BookOpen className="size-4 text-amber-500" />
              <h1 className="text-base sm:text-lg font-semibold">剧本工坊</h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isGenerating && (
              <Badge variant="outline" className="text-[10px] gap-1 h-5 px-1.5 text-amber-600 border-amber-300">
                <Loader2 className="size-2.5 animate-spin" />
                生成中
              </Badge>
            )}
            {novel && (
              <Badge variant="secondary" className="text-xs h-5">
                {chapters.length} 章
              </Badge>
            )}
            {novel?.parseStatus === 'parsed' && (
              <Badge variant="secondary" className="text-xs h-5 bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                已解析
              </Badge>
            )}
            {novel?.parseStatus === 'parsing' && (
              <Badge variant="secondary" className="text-xs h-5 bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                解析中
              </Badge>
            )}
            {novel && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs gap-1 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20"
                onClick={handleDeleteNovel}
                disabled={deletingNovel}
                title="删除小说重新上传"
              >
                {deletingNovel ? <Loader2 className="size-3 animate-spin" /> : <Trash2 className="size-3" />}
                <span className="hidden sm:inline">删除小说</span>
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* ── Pipeline stepper — horizontal, ThreeStageProgress-style ── */}
      <div className="shrink-0 border-b border-border/50 bg-muted/20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3">
          <div className="flex items-center justify-center gap-1 overflow-x-auto">
            {PIPELINE_STEPS.map((step, idx) => {
              const isActive = activeTab === step.key
              const isCompleted =
                (step.key === 'source' && chapters.length > 0) ||
                (step.key === 'config' && !!(parsedContent.skeleton && parsedContent.strategy)) ||
                (step.key === 'scripts' && episodes.length > 0)
              const Icon = step.icon
              const isDisabled = !novel && step.key !== 'source'
              return (
                <div key={step.key} className="flex items-center shrink-0">
                  <button
                    onClick={() => setActiveTab(step.key)}
                    disabled={isDisabled}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                      isActive
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : isCompleted
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20'
                        : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
                    } ${isDisabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}
                  >
                    <span className={`size-5 rounded-full flex items-center justify-center text-[10px] ${
                      isActive ? 'bg-primary-foreground/20' : isCompleted ? 'bg-emerald-500/20' : 'bg-muted'
                    }`}>
                      {isCompleted && !isActive ? <Check className="size-3" /> : <Icon className="size-3" />}
                    </span>
                    {step.label}
                    {step.key === 'scripts' && completedEpisodes > 0 && (
                      <Badge variant="secondary" className="text-[10px] px-1 py-0 ml-0.5 h-4">{completedEpisodes}</Badge>
                    )}
                  </button>
                  {idx < PIPELINE_STEPS.length - 1 && (
                    <div className={`w-6 sm:w-8 h-px ${isCompleted ? 'bg-emerald-500/40' : 'bg-border'}`} />
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* ── Main content — single column, centered (max-w-5xl) ── */}
      <main className="flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
          {/* ★★★ Tab content: conditional render — only one tab in DOM at a time ★★★ */}

          <SourceStep workbench={workbench} />

          <ConfigStep workbench={workbench} />

          <ScriptsStep workbench={workbench} />
        </div>
      </main>

      {/* ── Bottom action bar — prev / step-specific action / next ── */}
      <footer className="shrink-0 border-t border-border/50 bg-background/80 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={handlePrevStep}
            disabled={activeTab === 'source'}
            className="gap-1"
          >
            <ChevronLeft className="size-4" />
            <span className="hidden sm:inline">上一步</span>
          </Button>

          <div className="flex items-center gap-2">
            {isGenerating && generationProgress > 0 && (
              <div className="hidden sm:flex items-center gap-2 text-xs text-muted-foreground">
                <Progress value={generationProgress} className="h-1.5 w-24" />
                <span>{generationProgress}%</span>
              </div>
            )}
            {stepPrimaryAction && (
              <Button
                size="sm"
                onClick={stepPrimaryAction.onClick}
                disabled={stepPrimaryAction.disabled}
                className="gap-1.5"
              >
                <stepPrimaryAction.Icon className="size-4" />
                {stepPrimaryAction.label}
              </Button>
            )}
          </div>

          {activeTab === 'scripts' ? (
            <Button
              size="sm"
              onClick={() => {
                if (selectedDramaId && episodes[0]?.id) {
                  navigateToEpisode(selectedDramaId, episodes[0].id)
                }
              }}
              disabled={!canAdvance}
              className="gap-1"
            >
              <span className="hidden sm:inline">进入制作</span>
              <ChevronRight className="size-4" />
            </Button>
          ) : (
            <Button
              size="sm"
              onClick={handleNextStep}
              disabled={!canAdvance}
              className="gap-1"
            >
              <span className="hidden sm:inline">下一步</span>
              <ChevronRight className="size-4" />
            </Button>
          )}
        </div>
      </footer>
    </div>
  )
}
