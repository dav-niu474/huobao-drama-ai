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

export function ProjectDetailHeader({ state }: { state: ProjectDetailState }) {
  const { navigateToProjects, navigateToScriptWorkbench, loading, tc, tp, tn, STYLE_LABELS, setAddEpOpen, setSplitOpen, isEditingTitle, editTitle, setEditTitle, savingTitle, setCostStatsOpen, batchStatus, batchLoading, collabOpen, setCollabOpen, showDashboard, setShowDashboard, detailTab, setDetailTab, setPublishOpen, setImportOpen, drama, handleStartEditTitle, handleSaveTitle, handleCancelEditTitle, handleOpenLockSettings, handleStartBatch } = state
  return (
    <>
      {/* Header */}
      <header className="sticky top-0 z-10 border-b border-border/50 bg-background/80 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4">
          <div className="flex items-center justify-between gap-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={navigateToProjects}
              className="text-muted-foreground hover:text-foreground -ml-2"
            >
              <ArrowLeft className="size-4" />
              <span className="hidden sm:inline">{tn('backToProjects')}</span>
            </Button>
            <UserMenu />
          </div>

          {drama && (
            <div className="space-y-3 mt-4 pt-3 border-t border-border/30">
              {/* Title area - full width */}
              <div className="min-w-0">
                {isEditingTitle ? (
                  <div className="flex items-center gap-2">
                    <Input
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveTitle()
                        if (e.key === 'Escape') handleCancelEditTitle()
                      }}
                      onBlur={handleSaveTitle}
                      disabled={savingTitle}
                      autoFocus
                      className="text-xl sm:text-2xl font-bold h-auto py-0 px-1 border-primary/50"
                    />
                    {savingTitle && (
                      <span className="text-xs text-muted-foreground animate-pulse">{tc('saving')}</span>
                    )}
                  </div>
                ) : (
                  <div
                    className="group/title inline-flex items-center gap-1.5 cursor-pointer"
                    onDoubleClick={handleStartEditTitle}
                  >
                    <h1 className="text-xl sm:text-2xl font-bold truncate">{drama.title}</h1>
                    <Pencil className="size-4 text-muted-foreground opacity-0 group-hover/title:opacity-100 transition-opacity flex-shrink-0" />
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2 mt-2">
                  <Badge variant="secondary" className="text-xs">
                    {drama.genre}
                  </Badge>
                  <Badge variant="outline" className="text-xs">
                    {STYLE_LABELS[drama.style] ?? drama.style}
                  </Badge>
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Users className="size-3" />{drama.characters?.length ?? drama._count?.characters ?? 0}
                  </span>
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <MapPin className="size-3" />{drama.scenes?.length ?? drama._count?.scenes ?? 0}
                  </span>
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Film className="size-3" />{drama.episodes?.length ?? drama._count?.episodes ?? 0}{tc('episodes')}
                  </span>
                </div>
              </div>

              {/* Buttons row - wraps on small screens */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {/* Primary actions */}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const { navigateToScriptWorkbench } = useAppStore.getState()
                    navigateToScriptWorkbench(drama.id)
                  }}
                  className="h-7 text-xs gap-1"
                >
                  <Film className="size-3.5" />
                  <span className="hidden sm:inline">{tp('scriptWorkshop')}</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleStartBatch}
                  disabled={batchLoading || batchStatus?.status === 'running'}
                  className="h-7 text-xs gap-1"
                >
                  {batchStatus?.status === 'running' ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Clapperboard className="size-3.5" />
                  )}
                  <span className="hidden sm:inline">{tp('batchProduction')}</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCollabOpen(!collabOpen)}
                  className={`h-7 text-xs gap-1 ${collabOpen ? 'border-primary bg-primary/5' : ''}`}
                >
                  <Users className="size-3.5" />
                  <span className="hidden sm:inline">{tp('team')}</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowDashboard(!showDashboard)}
                  className={`h-7 text-xs gap-1 ${showDashboard ? 'border-primary bg-primary/5' : ''}`}
                >
                  <Activity className="size-3.5" />
                  <span className="hidden sm:inline">{tp('dashboard')}</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setDetailTab(detailTab === 'history' ? 'episodes' : 'history')}
                  className={`h-7 text-xs gap-1 ${detailTab === 'history' ? 'border-primary bg-primary/5' : ''}`}
                >
                  <History className="size-3.5" />
                  <span className="hidden sm:inline">{tp('generationHistory')}</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setDetailTab(detailTab === 'publish-records' ? 'episodes' : 'publish-records')}
                  className={`h-7 text-xs gap-1 ${detailTab === 'publish-records' ? 'border-primary bg-primary/5' : ''}`}
                >
                  <Send className="size-3.5" />
                  <span className="hidden sm:inline">{tp('publishRecords')}</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPublishOpen(true)}
                  className="h-7 text-xs gap-1"
                >
                  <Upload className="size-3.5" />
                  <span className="hidden sm:inline">{tp('publish')}</span>
                </Button>
                <Button onClick={() => setSplitOpen(true)} size="sm" variant="outline" className="h-7 text-xs gap-1">
                  <BookOpen className="size-3.5" />
                  <span className="hidden sm:inline">从小说分集</span>
                </Button>
                <Button onClick={() => setAddEpOpen(true)} size="sm" className="h-7 amber-glow">
                  <Plus className="size-4" />
                  <span className="hidden sm:inline">{tp('addEpisode')}</span>
                </Button>

                {/* Secondary actions in dropdown */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="h-7 text-xs gap-1">
                      <MoreHorizontal className="size-3.5" />
                      <span className="hidden sm:inline">{tp('moreActions')}</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => setCostStatsOpen(true)}>
                      <Coins className="size-4" />
                      {tp('costStats')}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={handleOpenLockSettings}>
                      <Settings2 className="size-4" />
                      {tp('aiLock')}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setImportOpen(true)}>
                      <Library className="size-4" />
                      {tp('importFromLibrary')}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          )}

          {loading && !drama && (
            <div className="space-y-3">
              <div className="h-7 w-48 shimmer rounded" />
              <div className="flex gap-2">
                <div className="h-5 w-14 shimmer rounded-full" />
                <div className="h-5 w-14 shimmer rounded-full" />
                <div className="h-5 w-24 shimmer rounded" />
              </div>
            </div>
          )}
        </div>
      </header>

    </>
  )
}
