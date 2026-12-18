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

export function ScriptsStep({ workbench }: { workbench: Workbench }) {
  const { novel, setNovel, chapters, setChapters, parsedContent, setParsedContent, episodes, setEpisodes, dataReady, setDataReady, leftOpen, setLeftOpen, selectedChapterIdx, setSelectedChapterIdx, activeTab, setActiveTab, generatingSkeleton, setGeneratingSkeleton, generatingStrategy, setGeneratingStrategy, generatingScripts, setGeneratingScripts, generationProgress, setGenerationProgress, episodeCount, setEpisodeCount, episodeRangeStart, setEpisodeRangeStart, episodeRangeEnd, setEpisodeRangeEnd, targetDuration, setTargetDuration, genreStyle, setGenreStyle, targetPlatform, setTargetPlatform, extractingEvents, setExtractingEvents, eventsData, setEventsData, uploading, setUploading, parsing, setParsing, parseProgress, setParseProgress, reparsing, setReparsing, inputMode, setInputMode, pastedText, setPastedText, pastedTitle, setPastedTitle, submittingPaste, setSubmittingPaste, skeletonEdit, setSkeletonEdit, strategyEdit, setStrategyEdit, editingSkeleton, setEditingSkeleton, editingStrategy, setEditingStrategy, expandedEpisode, setExpandedEpisode, episodeScripts, setEpisodeScripts, chapterSearch, setChapterSearch, deletingNovel, setDeletingNovel, regeneratingEp, setRegeneratingEp, savingSkeleton, setSavingSkeleton, savingStrategy, setSavingStrategy, selectedDramaId, navigateToProject, navigateToEpisode, currentDrama, toastRef, fileInputRef, mountedRef, selectedDramaIdRef, novelIdRef, isGenerating, selectedChapter, completedEpisodes, totalEpisodes, progressPercent, GENERIC_TITLE_PATTERNS, cleanChapterTitle, displayChapters, filteredChapters, getEpisodeDisplayTitle, loadNovelData, loadScriptStatus, loadedDramaIdRef, handleFileUpload, handleFileSelect, handlePasteSubmit, handleReparse, handleExtractEvents, handleGenerateSkeleton, handleGenerateStrategy, handleGenerateScripts, handleGenerateAll, handleViewEpisodeScript, handleChapterClick, handlePrevStep, canAdvance, handleNextStep, stepPrimaryAction, handleSaveSkeleton, handleSaveStrategy, handleRegenerateEpisode, handleDeleteNovel, toast } = workbench
  return (
    <>
          {/* ── Tab: 剧本输出 ── */}
          {activeTab === 'scripts' && (
            <div className="space-y-4">
              {!dataReady ? (
                <div className="flex flex-col items-center justify-center py-16">
                  <Loader2 className="size-8 animate-spin text-amber-500 mb-3" />
                  <p className="text-sm text-muted-foreground">正在加载数据...</p>
                </div>
              ) : episodes.length > 0 ? (
                <div className="space-y-3">
                  {/* Action bar: episode range + refresh */}
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span>共 {episodes.length} 集</span>
                      <span className="text-muted-foreground/40">·</span>
                      <span className="flex items-center gap-1">
                        <span className="size-1.5 rounded-full bg-emerald-500" />
                        已完成 {completedEpisodes}
                      </span>
                      <span className="text-muted-foreground/40">·</span>
                      <span>{progressPercent}%</span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] text-muted-foreground">集范围</span>
                        <Input type="number" min={1} value={episodeRangeStart} onChange={(e) => setEpisodeRangeStart(parseInt(e.target.value) || 1)} className="h-7 text-xs w-16" />
                        <span className="text-[10px] text-muted-foreground">至</span>
                        <Input type="number" min={1} value={episodeRangeEnd} onChange={(e) => setEpisodeRangeEnd(parseInt(e.target.value) || 10)} className="h-7 text-xs w-16" />
                      </div>
                      <Select value={targetDuration} onValueChange={setTargetDuration}>
                        <SelectTrigger className="h-7 w-28 text-xs">
                          <SelectValue placeholder="单集时长" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="90s">90 秒（竖屏）</SelectItem>
                          <SelectItem value="120s">2 分钟（标准）</SelectItem>
                          <SelectItem value="180s">3 分钟（剧情）</SelectItem>
                          <SelectItem value="300s">5 分钟（长集）</SelectItem>
                        </SelectContent>
                      </Select>
                      <Select value={genreStyle} onValueChange={setGenreStyle}>
                        <SelectTrigger className="h-7 w-24 text-xs">
                          <SelectValue placeholder="题材风格" />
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
                      <Select value={targetPlatform} onValueChange={setTargetPlatform}>
                        <SelectTrigger className="h-7 w-28 text-xs">
                          <SelectValue placeholder="目标平台" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="douyin">抖音</SelectItem>
                          <SelectItem value="kuaishou">快手</SelectItem>
                          <SelectItem value="wechat">微信视频号</SelectItem>
                          <SelectItem value="long">长视频平台</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={loadScriptStatus}>
                        <RefreshCw className="size-3" />刷新状态
                      </Button>
                    </div>
                  </div>
                  {isGenerating && generationProgress > 0 && (
                    <Progress value={generationProgress} className="h-1.5" />
                  )}
                  {/* Completion banner — all episodes generated, ready to enter production pipeline */}
                  {episodes.length > 0 && episodes.every((ep) => ep.scriptStatus === 'completed') && (
                    <div className="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="size-4 text-emerald-500" />
                        <span className="text-sm font-medium">全部 {episodes.length} 集剧本已生成完毕，可以进入管线制作</span>
                      </div>
                      <Button
                        size="sm"
                        className="gap-1"
                        onClick={() => navigateToEpisode(selectedDramaId!, episodes[0].id)}
                      >
                        进入第一集制作
                        <ChevronRight className="size-3.5" />
                      </Button>
                    </div>
                  )}
                  {episodes.map((ep) => (
                    <Card
                      key={ep.id}
                      className={`border-border/50 py-0 gap-0 ${ep.scriptStatus === 'completed' ? 'cursor-pointer hover:border-emerald-500/40 transition-colors' : ''}`}
                      onClick={() => {
                        if (ep.scriptStatus === 'completed' && selectedDramaId) {
                          navigateToEpisode(selectedDramaId, ep.id)
                        }
                      }}
                    >
                      <CardHeader
                        className="py-3 px-4 cursor-pointer hover:bg-muted/30 transition-colors"
                        onClick={(e) => {
                          // If script is completed, let the card-level onClick handle navigation
                          // (don't stop propagation so the event bubbles up to the Card).
                          // Otherwise, expand/collapse the inline preview.
                          if (ep.scriptStatus !== 'completed') {
                            e.stopPropagation()
                            handleViewEpisodeScript(ep.id)
                          }
                        }}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className="size-9 rounded-md bg-primary/10 flex items-center justify-center">
                              <span className="text-xs font-bold text-primary">E{String(ep.episodeNumber).padStart(2, '0')}</span>
                            </div>
                            <div>
                              <CardTitle className="text-sm font-medium">{getEpisodeDisplayTitle(ep)}</CardTitle>
                              <div className="flex items-center gap-2 mt-0.5"><StatusDot status={ep.scriptStatus} /></div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 text-xs gap-1"
                              disabled={regeneratingEp === ep.id || isGenerating}
                              onClick={(e) => {
                                e.stopPropagation()
                                handleRegenerateEpisode(ep.id)
                              }}
                              title="重新生成此集剧本"
                            >
                              {regeneratingEp === ep.id ? (
                                <Loader2 className="size-3 animate-spin" />
                              ) : (
                                <RotateCcw className="size-3" />
                              )}
                              重新生成
                            </Button>
                            <Button
                              variant="default"
                              size="sm"
                              className="h-7 text-xs gap-1"
                              disabled={ep.scriptStatus !== 'completed'}
                              onClick={(e) => {
                                e.stopPropagation()
                                if (selectedDramaId) navigateToEpisode(selectedDramaId, ep.id)
                              }}
                              title="进入此集的管线制作工作台"
                            >
                              <Clapperboard className="size-3" />
                              进入制作
                            </Button>
                            <ChevronDown className={`size-4 text-muted-foreground transition-transform duration-200 ${expandedEpisode === ep.id ? 'rotate-180' : ''}`} />
                          </div>
                        </div>
                      </CardHeader>
                      {expandedEpisode === ep.id && (
                        <CardContent className="pt-0 px-4 pb-4">
                          <div className="rounded-lg bg-muted/30 border border-border/50 p-3">
                            {episodeScripts[ep.id] ? (
                              <pre className="whitespace-pre-wrap text-xs leading-relaxed max-h-80 overflow-y-auto font-sans">{episodeScripts[ep.id]}</pre>
                            ) : (
                              <div className="flex items-center justify-center py-4"><Loader2 className="size-4 animate-spin text-muted-foreground" /></div>
                            )}
                          </div>
                        </CardContent>
                      )}
                    </Card>
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={<FileText className="size-10 text-amber-500" />}
                  title="剧本列表"
                  description="尚未生成剧本，请回到「生成配置」步骤，点击「一键生成剧本」开始"
                  actionLabel="前往生成配置"
                  onAction={() => setActiveTab('config')}
                  disabled={isGenerating}
                />
              )}
            </div>
          )}
    </>
  )
}
