'use client'

import { useScriptWorkbench } from '@/components/script-workbench/use-script-workbench'
import { EmptyState, StatusDot } from '@/components/script-workbench/shared'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import { BookOpen, FileText, Loader2, Check, CheckCircle2, ChevronLeft, ChevronRight, ChevronDown, Clapperboard, Sparkles, Brain, Play, RotateCcw, FileUp, Settings, RefreshCw, Zap, Eye, Globe, X, Trash2 } from 'lucide-react'

type Workbench = ReturnType<typeof useScriptWorkbench>

export function ConfigStep({ workbench }: { workbench: Workbench }) {
  const { novel, setNovel, chapters, setChapters, parsedContent, setParsedContent, episodes, setEpisodes, dataReady, setDataReady, leftOpen, setLeftOpen, selectedChapterIdx, setSelectedChapterIdx, activeTab, setActiveTab, generatingSkeleton, setGeneratingSkeleton, generatingStrategy, setGeneratingStrategy, generatingScripts, setGeneratingScripts, generationProgress, setGenerationProgress, episodeCount, setEpisodeCount, episodeRangeStart, setEpisodeRangeStart, episodeRangeEnd, setEpisodeRangeEnd, targetDuration, setTargetDuration, genreStyle, setGenreStyle, targetPlatform, setTargetPlatform, extractingEvents, setExtractingEvents, eventsData, setEventsData, uploading, setUploading, parsing, setParsing, parseProgress, setParseProgress, reparsing, setReparsing, inputMode, setInputMode, pastedText, setPastedText, pastedTitle, setPastedTitle, submittingPaste, setSubmittingPaste, skeletonEdit, setSkeletonEdit, strategyEdit, setStrategyEdit, editingSkeleton, setEditingSkeleton, editingStrategy, setEditingStrategy, expandedEpisode, setExpandedEpisode, episodeScripts, setEpisodeScripts, chapterSearch, setChapterSearch, deletingNovel, setDeletingNovel, regeneratingEp, setRegeneratingEp, savingSkeleton, setSavingSkeleton, savingStrategy, setSavingStrategy, selectedDramaId, navigateToProject, navigateToEpisode, currentDrama, toastRef, fileInputRef, mountedRef, selectedDramaIdRef, novelIdRef, isGenerating, selectedChapter, completedEpisodes, totalEpisodes, progressPercent, GENERIC_TITLE_PATTERNS, cleanChapterTitle, displayChapters, filteredChapters, getEpisodeDisplayTitle, loadNovelData, loadScriptStatus, loadedDramaIdRef, handleFileUpload, handleFileSelect, handlePasteSubmit, handleReparse, handleExtractEvents, handleGenerateSkeleton, handleGenerateStrategy, handleGenerateScripts, handleGenerateAll, handleViewEpisodeScript, handleChapterClick, handlePrevStep, canAdvance, handleNextStep, stepPrimaryAction, handleSaveSkeleton, handleSaveStrategy, handleRegenerateEpisode, handleDeleteNovel, toast } = workbench
  return (
    <>
          {/* ── Tab: 生成配置 ── */}
          {/* NEW: Combines the old events/skeleton/strategy steps into one click.
              User configures episode count, chapter range, duration, style,
              platform; then clicks "一键生成剧本" which internally auto-runs
              skeleton → strategy → scripts in sequence via handleGenerateAll. */}
          {activeTab === 'config' && (
            <div className="space-y-4">
              {!dataReady ? (
                <div className="flex flex-col items-center justify-center py-16">
                  <Loader2 className="size-8 animate-spin text-amber-500 mb-3" />
                  <p className="text-sm text-muted-foreground">正在加载数据...</p>
                </div>
              ) : !novel ? (
                <EmptyState
                  icon={<Settings className="size-10 text-amber-500" />}
                  title="尚未上传小说"
                  description="请先回到第一步上传小说文件或粘贴文本，解析完成后再来此生成配置"
                />
              ) : (
                <>
                  {/* Header card — shows source-novel summary */}
                  <Card className="border-border/50 py-0 gap-0">
                    <CardHeader className="border-b border-border/50 py-3 px-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-amber-600 border-amber-300 shrink-0">
                            小说
                          </Badge>
                          <span className="text-sm font-medium truncate">
                            {novel.title || '未命名小说'}
                          </span>
                          <span className="text-[10px] text-muted-foreground shrink-0">
                            · {chapters.length} 章
                          </span>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs gap-1"
                          onClick={() => setActiveTab('source')}
                        >
                          <ChevronLeft className="size-3" />查看原文
                        </Button>
                      </div>
                    </CardHeader>
                  </Card>

                  {/* Generation config card */}
                  <Card className="border-border/50 py-0 gap-0">
                    <CardHeader className="border-b border-border/50 py-3 px-4">
                      <div className="flex items-center gap-2">
                        <Settings className="size-4 text-primary" />
                        <CardTitle className="text-sm">生成配置</CardTitle>
                      </div>
                    </CardHeader>
                    <CardContent className="p-4 space-y-4">
                      {/* Episode count — single input, replaces range start/end */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-foreground flex items-center gap-1.5">
                            <Play className="size-3 text-muted-foreground" />
                            集数
                          </label>
                          <Input
                            type="number"
                            min={1}
                            max={200}
                            value={episodeCount}
                            onChange={(e) => {
                              const n = parseInt(e.target.value) || 0
                              setEpisodeCount(n)
                              // keep episodeRangeStart/End in sync for internal handlers
                              setEpisodeRangeStart(1)
                              setEpisodeRangeEnd(n)
                            }}
                            className="h-9 text-sm"
                            disabled={isGenerating}
                          />
                          <p className="text-[10px] text-muted-foreground">
                            将生成 {episodeCount > 0 ? episodeCount : 0} 集短剧剧本
                          </p>
                        </div>

                        {/* Chapter range — which chapters to base scripts on */}
                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-foreground flex items-center gap-1.5">
                            <FileText className="size-3 text-muted-foreground" />
                            章节范围
                          </label>
                          <div className="flex items-center gap-1.5">
                            <Input
                              type="number"
                              min={1}
                              max={chapters.length || 1}
                              value={episodeRangeStart}
                              onChange={(e) => setEpisodeRangeStart(Math.max(1, parseInt(e.target.value) || 1))}
                              className="h-9 text-sm w-20"
                              disabled={isGenerating}
                            />
                            <span className="text-xs text-muted-foreground">至</span>
                            <Input
                              type="number"
                              min={episodeRangeStart}
                              max={chapters.length || 999}
                              value={Math.min(episodeRangeEnd, chapters.length || episodeRangeEnd)}
                              onChange={(e) => setEpisodeRangeEnd(Math.max(episodeRangeStart, parseInt(e.target.value) || episodeRangeStart))}
                              className="h-9 text-sm w-20"
                              disabled={isGenerating}
                            />
                            <span className="text-[10px] text-muted-foreground shrink-0">/ {chapters.length} 章</span>
                          </div>
                          <p className="text-[10px] text-muted-foreground">
                            选择用作剧本素材的章节范围
                          </p>
                        </div>
                      </div>

                      {/* Duration / Style / Platform — three selectors side by side */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-foreground flex items-center gap-1.5">
                            <Clapperboard className="size-3 text-muted-foreground" />
                            单集时长
                          </label>
                          <Select value={targetDuration} onValueChange={setTargetDuration} disabled={isGenerating}>
                            <SelectTrigger className="h-9 text-sm">
                              <SelectValue placeholder="选择时长" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="90s">90 秒（竖屏）</SelectItem>
                              <SelectItem value="120s">2 分钟（标准）</SelectItem>
                              <SelectItem value="180s">3 分钟（剧情）</SelectItem>
                              <SelectItem value="300s">5 分钟（长集）</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-foreground flex items-center gap-1.5">
                            <Brain className="size-3 text-muted-foreground" />
                            题材风格
                          </label>
                          <Select value={genreStyle} onValueChange={setGenreStyle} disabled={isGenerating}>
                            <SelectTrigger className="h-9 text-sm">
                              <SelectValue placeholder="选择风格" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="都市">都市</SelectItem>
                              <SelectItem value="古装">古装</SelectItem>
                              <SelectItem value="悬疑">悬疑</SelectItem>
                              <SelectItem value="科幻">科幻</SelectItem>
                              <SelectItem value="甜宠">甜宠</SelectItem>
                              <SelectItem value="复仇">复仇</SelectItem>
                              <SelectItem value="励志">励志</SelectItem>
                              <SelectItem value="校园">校园</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-foreground flex items-center gap-1.5">
                            <Globe className="size-3 text-muted-foreground" />
                            目标平台
                          </label>
                          <Select value={targetPlatform} onValueChange={setTargetPlatform} disabled={isGenerating}>
                            <SelectTrigger className="h-9 text-sm">
                              <SelectValue placeholder="选择平台" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="douyin">抖音</SelectItem>
                              <SelectItem value="kuaishou">快手</SelectItem>
                              <SelectItem value="wechat">微信视频号</SelectItem>
                              <SelectItem value="long">长视频平台</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      {/* Skeleton/Strategy status pills — show whether intermediate
                          artifacts already exist (so the user knows handleGenerateAll
                          will skip those phases). */}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Badge
                          variant="outline"
                          className={`text-[10px] gap-1 px-1.5 ${
                            parsedContent.skeleton
                              ? 'text-emerald-600 border-emerald-300'
                              : 'text-muted-foreground'
                          }`}
                        >
                          {parsedContent.skeleton ? <Check className="size-2.5" /> : <Brain className="size-2.5" />}
                          故事骨架 {parsedContent.skeleton ? '已就绪' : '待生成'}
                        </Badge>
                        <Badge
                          variant="outline"
                          className={`text-[10px] gap-1 px-1.5 ${
                            parsedContent.strategy
                              ? 'text-emerald-600 border-emerald-300'
                              : 'text-muted-foreground'
                          }`}
                        >
                          {parsedContent.strategy ? <Check className="size-2.5" /> : <Sparkles className="size-2.5" />}
                          改编策略 {parsedContent.strategy ? '已就绪' : '待生成'}
                        </Badge>
                        <span className="text-[10px] text-muted-foreground ml-auto">
                          点击下方按钮将自动完成：骨架 → 策略 → 剧本
                        </span>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Big primary action — 一键生成剧本 */}
                  <Card className="border-primary/30 bg-primary/5 py-0 gap-0">
                    <CardContent className="p-4 flex flex-col items-center gap-3">
                      {isGenerating && generationProgress > 0 && (
                        <div className="w-full max-w-md space-y-1.5">
                          <Progress value={generationProgress} className="h-2" />
                          <p className="text-[10px] text-center text-muted-foreground">
                            {generationProgress < 30 ? '正在生成故事骨架...'
                              : generationProgress < 50 ? '正在生成改编策略...'
                              : `正在生成剧本 (${Math.round((generationProgress - 50) / 50 * episodeCount)}/${episodeCount})...`}
                          </p>
                        </div>
                      )}
                      <Button
                        size="lg"
                        className="w-full max-w-md h-11 text-sm gap-2"
                        onClick={handleGenerateAll}
                        disabled={!novel || isGenerating || episodeCount <= 0}
                      >
                        {isGenerating ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Sparkles className="size-4" />
                        )}
                        {isGenerating ? '生成中...' : '一键生成剧本'}
                      </Button>
                      <p className="text-[10px] text-muted-foreground text-center max-w-md">
                        将自动生成故事骨架、改编策略，并按集数逐集生成剧本。每集约 20-30 秒，请耐心等待。
                      </p>
                    </CardContent>
                  </Card>
                </>
              )}
            </div>
          )}
    </>
  )
}
