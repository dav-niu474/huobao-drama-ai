'use client'

import { useEffect, useState, useCallback } from 'react'
import { motion } from 'framer-motion'
import { useTranslations } from 'next-intl'
import { useAppStore, type DramaDetail, type LockedConfig } from '@/lib/store'
import { api } from '@/lib/api'
import { useToast } from '@/hooks/use-toast'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ArrowLeft, Plus, Film, Users, MapPin, ChevronRight, Clock, Pencil, Lock, LockOpen, Settings2, Loader2, Coins, Library, Download, Package, Play, Pause, RefreshCw, ChevronDown, ChevronUp, Clapperboard, BookOpen, Palette, ArrowRight, X, Activity, Upload, History, Send, MoreHorizontal } from 'lucide-react'
import { UserMenu } from '@/components/user-menu'
import { ModelSelector } from '@/components/model-selector'
import { Separator } from '@/components/ui/separator'
import { CostStatsPanel } from '@/components/episode/cost-stats-panel'
import { CollaborationPanel } from '@/components/collaboration-panel'
import { ProjectDashboard } from '@/components/project-dashboard'
import { GenerationHistory } from '@/components/generation-history'
import { PublishDialog } from '@/components/publish-dialog'
import { PublishRecordsPanel } from '@/components/publish/publish-records-panel'
import { EpisodeSplitDialog } from '@/components/episode/episode-split-dialog'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { buildStyleLabels, formatDuration, isLocked } from './helpers'
import { DramaFinalCutCard, type DramaMergeStatus } from './drama-final-cut-card'
import { EpisodeCard } from './episode-card'
import { ThreeStageProgress } from './three-stage-progress'

import { type ProjectDetailState } from './use-project-detail'

export function ProjectDetailContent({ state }: { state: ProjectDetailState }) {
  const { navigateToEpisode, navigateToScriptWorkbench, loading, tc, tp, setSplitOpen, bulkLoading, batchStatus, batchLoading, batchExpanded, setBatchExpanded, mergeStatus, merging, collabOpen, setCollabOpen, showDashboard, setShowDashboard, detailTab, handleMergeDrama, drama, handleBulkLock, handleBulkUnlock, handleStartBatch, handlePauseBatch, handleResumeBatch, handleRetryFailedEpisodes } = state
  return (
    <>
      {/* Episodes list / Generation History / Publish Records + Collaboration sidebar */}
      <div className="flex-1 flex overflow-hidden">
        {showDashboard && drama ? (
          <ProjectDashboard dramaId={drama.id} onBack={() => setShowDashboard(false)} />
        ) : detailTab === 'history' && drama ? (
          <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-6">
            <GenerationHistory dramaId={drama.id} />
          </main>
        ) : detailTab === 'publish-records' && drama ? (
          <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-6">
            <PublishRecordsPanel dramaId={drama.id} />
          </main>
        ) : (
        <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-6">
        {loading && !drama ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Card key={i} className="py-0 gap-0">
                <CardContent className="p-4 flex items-center gap-4">
                  <div className="size-11 shimmer rounded-lg" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-32 shimmer rounded" />
                    <div className="h-3 w-20 shimmer rounded" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : drama && drama.episodes && drama.episodes.length > 0 ? (
          <div className="space-y-3">
            {/* Bulk action bar */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span>{drama.episodes.length} {tc('episodes')}</span>
                {drama.episodes.some((ep) => isLocked(ep.lockedConfig)) && (
                  <Badge variant="secondary" className="text-[10px] gap-1 h-5">
                    <Lock className="size-2.5" />
                    {drama.episodes.filter((ep) => isLocked(ep.lockedConfig)).length} {tp('locked')}
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs h-7 gap-1 text-amber-600 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/20"
                  onClick={handleBulkLock}
                  disabled={bulkLoading}
                >
                  {bulkLoading ? <Loader2 className="size-3 animate-spin" /> : <Lock className="size-3" />}
                  {tp('lockAll')}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs h-7 gap-1 text-muted-foreground hover:text-foreground"
                  onClick={handleBulkUnlock}
                  disabled={bulkLoading}
                >
                  <LockOpen className="size-3" />
                  {tp('unlockAll')}
                </Button>
              </div>
            </div>

            {/* ── Batch Pipeline Card ── */}
            {batchStatus && (
              <Card className="border-primary/20 bg-primary/5 py-0 gap-0">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <Clapperboard className="size-4 text-primary" />
                        <h3 className="text-sm font-medium">{tp('batchPipeline')}</h3>
                        <Badge
                          variant={batchStatus.status === 'running' ? 'default' : batchStatus.status === 'completed' ? 'secondary' : batchStatus.status === 'paused' ? 'outline' : 'destructive'}
                          className="text-[10px] px-1.5 py-0"
                        >
                          {batchStatus.status === 'running' ? tp('batchRunning') : batchStatus.status === 'completed' ? tp('batchCompleted') : batchStatus.status === 'paused' ? tp('batchPaused') : tc('failed')}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {tp('episodeComplete', { completed: batchStatus.completedEpisodes, total: batchStatus.totalEpisodes })} ({batchStatus.progressPercent}%)
                        {batchStatus.status === 'running' && ` — ${tp('currentEpisode', { episode: batchStatus.currentEpisode })} ${batchStatus.currentStep}`}
                      </p>
                      {/* Progress bar */}
                      <div className="mt-2 h-2 bg-muted rounded-full overflow-hidden">
                        <div
                          className="h-full bg-primary rounded-full transition-all duration-500"
                          style={{ width: `${batchStatus.progressPercent}%` }}
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      {batchStatus.status === 'running' && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs gap-1"
                          onClick={handlePauseBatch}
                          disabled={batchLoading}
                        >
                          <Pause className="size-3" />
                          {tp('pause')}
                        </Button>
                      )}
                      {batchStatus.status === 'paused' && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs gap-1"
                          onClick={handleResumeBatch}
                          disabled={batchLoading}
                        >
                          <Play className="size-3" />
                          {tp('resume')}
                        </Button>
                      )}
                      {batchStatus.status === 'completed' && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs gap-1"
                          onClick={handleStartBatch}
                          disabled={batchLoading}
                        >
                          <RefreshCw className="size-3" />
                          {tp('reExecute')}
                        </Button>
                      )}
                      {(batchStatus.status === 'completed' || batchStatus.status === 'failed') &&
                        batchStatus.episodes.some(
                          (e) => e.status === 'failed' || (e.stepErrors && e.stepErrors.length > 0)
                        ) && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs gap-1 border-red-500/40 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                          onClick={handleRetryFailedEpisodes}
                          disabled={batchLoading}
                        >
                          <RefreshCw className="size-3" />
                          {tp('retryFailedEpisodes')}
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs gap-0.5"
                        onClick={() => setBatchExpanded(!batchExpanded)}
                      >
                        {batchExpanded ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
                        {tp('details')}
                      </Button>
                    </div>
                  </div>

                  {/* Episode grid (expandable) */}
                  {batchExpanded && batchStatus.episodes.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-border/50">
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-96 overflow-y-auto">
                        {batchStatus.episodes.map((ep) => (
                          <div
                            key={ep.episodeId}
                            className={`p-2 rounded-lg border text-xs ${
                              ep.status === 'completed'
                                ? 'border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/20'
                                : ep.status === 'running'
                                ? 'border-primary/30 bg-primary/5'
                                : ep.status === 'failed'
                                ? 'border-red-500/30 bg-red-50/50 dark:bg-red-950/20'
                                : 'border-border/50 bg-muted/30'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 mb-1">
                              <span className="font-medium truncate">
                                E{String(ep.episodeNumber).padStart(2, '0')}
                              </span>
                              <Badge
                                variant={
                                  ep.status === 'completed' ? 'secondary' :
                                  ep.status === 'running' ? 'default' :
                                  ep.status === 'failed' ? 'destructive' : 'outline'
                                }
                                className="text-[9px] px-1 py-0 h-4"
                              >
                                {ep.status === 'completed' ? tc('completedShort') :
                                 ep.status === 'running' ? tp('batchRunningShort') :
                                 ep.status === 'failed' ? tc('failedShort') :
                                 ep.status === 'skipped' ? tc('skippedShort') : tc('waitingShort')}
                              </Badge>
                            </div>
                            <p className="text-muted-foreground truncate mb-1">
                              {ep.title}
                            </p>
                            <div className="flex items-center gap-1">
                              <span className="text-muted-foreground">
                                {ep.completedSteps}/{ep.totalSteps}{tc('steps')}
                              </span>
                              <div className="flex-1 h-1 bg-muted rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all ${
                                    ep.status === 'completed' ? 'bg-emerald-500' :
                                    ep.status === 'running' ? 'bg-primary' :
                                    ep.status === 'failed' ? 'bg-red-500' : 'bg-muted-foreground/30'
                                  }`}
                                  style={{ width: `${ep.totalSteps > 0 ? (ep.completedSteps / ep.totalSteps) * 100 : 0}%` }}
                                />
                              </div>
                            </div>
                            {ep.currentStep && (
                              <p className="text-[10px] text-muted-foreground mt-0.5 truncate">
                                → {ep.currentStep}
                              </p>
                            )}
                            {ep.stepErrors && ep.stepErrors.length > 0 && (
                              <div className="mt-1 pt-1 border-t border-red-500/20">
                                {ep.stepErrors.slice(0, 3).map((se, i) => (
                                  <p
                                    key={i}
                                    className="text-[10px] text-red-500 truncate"
                                    title={`${tp('stepFailureHeading')}：${se}`}
                                  >
                                    ⚠ {se}
                                  </p>
                                ))}
                                {ep.stepErrors.length > 3 && (
                                  <p className="text-[10px] text-red-400/70">
                                    +{ep.stepErrors.length - 3} more…
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* ── Drama Final Cut Card (整剧成片) ── */}
            {mergeStatus && mergeStatus.episodes.total > 0 && (
              <DramaFinalCutCard status={mergeStatus} merging={merging} onMerge={handleMergeDrama} />
            )}

            {drama.episodes
              .sort((a, b) => a.episodeNumber - b.episodeNumber)
              .map((ep) => (
                <EpisodeCard
                  key={ep.id}
                  episode={ep}
                  onClick={() => navigateToEpisode(drama.id, ep.id)}
                  tc={tc}
                  tp={tp}
                />
              ))}
          </div>
        ) : drama ? (
          /* Empty state — guide user to Script Workshop to generate script first */
          <div className="flex items-center justify-center py-20">
            <Card
              className="w-full max-w-md border-2 border-primary/30 bg-primary/5 hover:border-primary/60 hover:shadow-[0_0_24px_oklch(0.72_0.15_75/0.2)] transition-all duration-300 cursor-pointer py-0 gap-0"
              onClick={() => navigateToScriptWorkbench(drama.id)}
            >
              <CardContent className="p-10 flex flex-col items-center gap-5 text-center">
                <div className="size-16 rounded-full bg-primary/15 flex items-center justify-center ring-4 ring-primary/10">
                  <BookOpen className="size-8 text-primary" />
                </div>
                <div className="space-y-2">
                  <p className="text-base font-semibold">{tp('startWithScriptWorkshop')}</p>
                  <p className="text-sm text-muted-foreground leading-relaxed max-w-sm">
                    {tp('scriptWorkshopGuide')}
                  </p>
                </div>
                <Button className="gap-2 mt-2" size="sm">
                  <BookOpen className="size-4" />
                  {tp('enterScriptWorkshop')}
                </Button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    setSplitOpen(true)
                  }}
                  className="text-xs text-muted-foreground hover:text-foreground underline-offset-4 hover:underline mt-2"
                >
                  或从小说分集 — 粘贴小说，按每集章节数自动拆分为多集
                </button>
              </CardContent>
            </Card>
          </div>
        ) : null}
        </main>
        )}

        {/* ── Collaboration Sidebar ── */}
        {collabOpen && (
          <motion.aside
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 320, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="border-l border-border/50 bg-background shrink-0 overflow-hidden"
          >
            <div className="w-80 h-full flex flex-col">
              <div className="flex items-center justify-between px-3 py-2 border-b border-border/50">
                <h3 className="text-sm font-medium">{tp('teamCollab')}</h3>
                <Button
                  variant="ghost"
                  size="sm"
                  className="size-6 p-0"
                  onClick={() => setCollabOpen(false)}
                >
                  <X className="size-3.5" />
                </Button>
              </div>
              <div className="flex-1 overflow-hidden p-2">
                <CollaborationPanel
                  dramaId={drama?.id ?? ''}
                  episodes={drama?.episodes?.map((ep) => ({
                    id: ep.id,
                    title: ep.title,
                    episodeNumber: ep.episodeNumber,
                  })) ?? []}
                />
              </div>
            </div>
          </motion.aside>
        )}
      </div>

    </>
  )
}
