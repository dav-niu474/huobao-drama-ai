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

export function SourceStep({ workbench }: { workbench: Workbench }) {
  const { novel, setNovel, chapters, setChapters, parsedContent, setParsedContent, episodes, setEpisodes, dataReady, setDataReady, leftOpen, setLeftOpen, selectedChapterIdx, setSelectedChapterIdx, activeTab, setActiveTab, generatingSkeleton, setGeneratingSkeleton, generatingStrategy, setGeneratingStrategy, generatingScripts, setGeneratingScripts, generationProgress, setGenerationProgress, episodeCount, setEpisodeCount, episodeRangeStart, setEpisodeRangeStart, episodeRangeEnd, setEpisodeRangeEnd, targetDuration, setTargetDuration, genreStyle, setGenreStyle, targetPlatform, setTargetPlatform, extractingEvents, setExtractingEvents, eventsData, setEventsData, uploading, setUploading, parsing, setParsing, parseProgress, setParseProgress, reparsing, setReparsing, inputMode, setInputMode, pastedText, setPastedText, pastedTitle, setPastedTitle, submittingPaste, setSubmittingPaste, skeletonEdit, setSkeletonEdit, strategyEdit, setStrategyEdit, editingSkeleton, setEditingSkeleton, editingStrategy, setEditingStrategy, expandedEpisode, setExpandedEpisode, episodeScripts, setEpisodeScripts, chapterSearch, setChapterSearch, deletingNovel, setDeletingNovel, regeneratingEp, setRegeneratingEp, savingSkeleton, setSavingSkeleton, savingStrategy, setSavingStrategy, selectedDramaId, navigateToProject, navigateToEpisode, currentDrama, toastRef, fileInputRef, mountedRef, selectedDramaIdRef, novelIdRef, isGenerating, selectedChapter, completedEpisodes, totalEpisodes, progressPercent, GENERIC_TITLE_PATTERNS, cleanChapterTitle, displayChapters, filteredChapters, getEpisodeDisplayTitle, loadNovelData, loadScriptStatus, loadedDramaIdRef, handleFileUpload, handleFileSelect, handlePasteSubmit, handleReparse, handleExtractEvents, handleGenerateSkeleton, handleGenerateStrategy, handleGenerateScripts, handleGenerateAll, handleViewEpisodeScript, handleChapterClick, handlePrevStep, canAdvance, handleNextStep, stepPrimaryAction, handleSaveSkeleton, handleSaveStrategy, handleRegenerateEpisode, handleDeleteNovel, toast } = workbench
  return (
    <>
          {/* ── Tab: 章节原文 ── */}
          {activeTab === 'source' && (
            <div className="space-y-4">
              {!dataReady ? (
                <div className="flex flex-col items-center justify-center py-16">
                  <Loader2 className="size-8 animate-spin text-amber-500 mb-3" />
                  <p className="text-sm text-muted-foreground">正在加载数据...</p>
                </div>
              ) : !novel ? (
                /* Empty state — friendly upload/paste card, centered */
                <Card
                  className="w-full max-w-2xl mx-auto border-2 border-primary/30 bg-primary/5 hover:border-primary/60 hover:shadow-[0_0_24px_oklch(0.72_0.15_75/0.2)] transition-all duration-300 py-0 gap-0"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={async (e) => {
                    e.preventDefault()
                    const f = e.dataTransfer.files[0]
                    if (f) await handleFileUpload(f)
                  }}
                >
                  <CardContent className="p-8 flex flex-col items-center gap-5 text-center">
                    <div className="size-14 rounded-full bg-primary/15 flex items-center justify-center ring-4 ring-primary/10">
                      <BookOpen className="size-7 text-primary" />
                    </div>
                    <div className="space-y-1.5">
                      <h3 className="text-base font-semibold">上传小说开始创作</h3>
                      <p className="text-sm text-muted-foreground leading-relaxed max-w-md">
                        上传 .txt / .docx 文件或直接粘贴文本，系统将自动解析章节结构并生成剧本
                      </p>
                    </div>

                    {/* Mode switcher */}
                    <div className="flex items-center gap-1 p-1 bg-muted/40 rounded-md w-full max-w-xs">
                      <button
                        type="button"
                        onClick={() => setInputMode('upload')}
                        className={`flex-1 px-3 py-1.5 text-xs font-medium rounded transition-colors flex items-center justify-center gap-1.5 ${
                          inputMode === 'upload'
                            ? 'bg-background text-foreground shadow-sm'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        <FileUp className="size-3.5" />
                        文件上传
                      </button>
                      <button
                        type="button"
                        onClick={() => setInputMode('paste')}
                        className={`flex-1 px-3 py-1.5 text-xs font-medium rounded transition-colors flex items-center justify-center gap-1.5 ${
                          inputMode === 'paste'
                            ? 'bg-background text-foreground shadow-sm'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        <FileText className="size-3.5" />
                        文本粘贴
                      </button>
                    </div>

                    {inputMode === 'upload' ? (
                      <button
                        type="button"
                        className="w-full border-2 border-dashed border-border/60 rounded-lg p-6 text-center hover:border-primary/40 transition-colors cursor-pointer"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <FileUp className="size-8 mx-auto text-muted-foreground/40 mb-2" />
                        <p className="text-sm font-medium">上传小说文件</p>
                        <p className="text-xs text-muted-foreground mt-1">支持 .txt 和 .docx 格式 · 拖拽文件或点击选择</p>
                        {uploading && <Loader2 className="size-4 mx-auto mt-2 animate-spin text-amber-500" />}
                      </button>
                    ) : (
                      <div className="w-full space-y-2 text-left">
                        <Input
                          placeholder="小说标题（可选，留空则使用'粘贴文本'）"
                          value={pastedTitle}
                          onChange={(e) => setPastedTitle(e.target.value)}
                          className="h-8 text-xs"
                        />
                        <Textarea
                          placeholder="在此粘贴小说文本内容...&#10;&#10;支持任意长度文本，系统将自动识别章节结构。&#10;建议粘贴完整小说或部分章节，每章节会自动识别。"
                          value={pastedText}
                          onChange={(e) => setPastedText(e.target.value)}
                          className="min-h-[200px] text-xs font-mono resize-y"
                        />
                        <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                          <span>{pastedText.length.toLocaleString()} 字符</span>
                          {pastedText.length > 0 && pastedText.length < 10 && (
                            <span className="text-amber-500">至少需要 10 个字符</span>
                          )}
                        </div>
                        <Button
                          size="sm"
                          className="w-full h-8 text-xs gap-1.5"
                          onClick={handlePasteSubmit}
                          disabled={pastedText.trim().length < 10 || submittingPaste}
                        >
                          {submittingPaste ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="size-3.5" />
                          )}
                          提交并解析
                        </Button>
                      </div>
                    )}
                    <input ref={fileInputRef} type="file" accept=".txt,.docx" className="hidden" onChange={handleFileSelect} />
                  </CardContent>
                </Card>
              ) : parsing ? (
                /* Parsing in progress — show progress card */
                <Card className="w-full max-w-xl mx-auto border-amber-500/30 bg-amber-50/50 dark:bg-amber-950/10 py-0 gap-0">
                  <CardContent className="p-8 flex flex-col items-center gap-3 text-center">
                    <Loader2 className="size-10 animate-spin text-amber-500" />
                    <div className="space-y-1">
                      <p className="text-sm font-medium">正在解析小说...</p>
                      <p className="text-xs text-muted-foreground">
                        AI 正在切分章节，通常需要 30-60 秒
                      </p>
                    </div>
                    {parseProgress.total > 0 && (
                      <div className="w-full max-w-xs space-y-1.5">
                        <Progress value={(parseProgress.current / parseProgress.total) * 100} className="h-1.5" />
                        <p className="text-[10px] text-muted-foreground">
                          {parseProgress.current} / {parseProgress.total} · {parseProgress.message}
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ) : selectedChapter ? (
                /* Chapter viewer — content card with prev/next */
                <Card className="border-border/50 py-0 gap-0">
                  <CardHeader className="border-b border-border/50 py-3 px-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 shrink-0 text-amber-600 border-amber-300">
                          第 {selectedChapterIdx! + 1} 章
                        </Badge>
                        <h2 className="text-sm font-semibold truncate">
                          {displayChapters[selectedChapterIdx!]?.displayTitle || selectedChapter.title}
                        </h2>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button variant="ghost" size="sm" className="h-7 text-xs gap-1" disabled={selectedChapterIdx === 0}
                          onClick={() => setSelectedChapterIdx(selectedChapterIdx! - 1)}>
                          <ChevronLeft className="size-3" />上一章
                        </Button>
                        <Button variant="ghost" size="sm" className="h-7 text-xs gap-1" disabled={selectedChapterIdx === displayChapters.length - 1}
                          onClick={() => setSelectedChapterIdx(selectedChapterIdx! + 1)}>
                          下一章<ChevronRight className="size-3" />
                        </Button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="p-4">
                    <pre className="whitespace-pre-wrap text-sm leading-relaxed font-sans">
                      {selectedChapter.content}
                    </pre>
                  </CardContent>
                </Card>
              ) : chapters.length > 0 ? (
                /* Chapter grid — pick a chapter to view */
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <h3 className="text-base font-semibold">章节列表</h3>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        共 {chapters.length} 章 · 点击任一章节查看原文
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {chapters.length > 10 && (
                        <Input
                          placeholder="搜索章节..."
                          value={chapterSearch}
                          onChange={(e) => setChapterSearch(e.target.value)}
                          className="h-8 text-xs w-40"
                        />
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs gap-1"
                        onClick={handleReparse}
                        disabled={reparsing}
                        title="重新解析章节"
                      >
                        {reparsing ? <Loader2 className="size-3 animate-spin" /> : <RotateCcw className="size-3" />}
                        重新解析
                      </Button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {filteredChapters.map((ch, idx) => {
                      const originalIdx = displayChapters.findIndex(
                        (dc) => dc.index === ch.index
                      )
                      return (
                        <button
                          key={`ch-${ch.index}-${idx}`}
                          onClick={() => handleChapterClick(originalIdx)}
                          className="text-left px-3 py-2.5 rounded-lg border border-border/50 hover:border-primary/40 hover:bg-primary/5 transition-colors text-sm flex items-center gap-2.5"
                        >
                          <span className="size-7 rounded-md bg-muted/60 flex items-center justify-center text-xs font-mono shrink-0 text-muted-foreground">
                            {originalIdx + 1}
                          </span>
                          <span className="truncate flex-1">{ch.displayTitle}</span>
                          <ChevronRight className="size-3.5 text-muted-foreground/40 shrink-0" />
                        </button>
                      )
                    })}
                  </div>
                </div>
              ) : (
                <EmptyState
                  icon={<Eye className="size-10 text-amber-500" />}
                  title="章节原文"
                  description="小说正在解析中，解析完成后即可查看章节内容"
                />
              )}
            </div>
          )}
    </>
  )
}
