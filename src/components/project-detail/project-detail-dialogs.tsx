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

export function ProjectDetailDialogs({ state }: { state: ProjectDetailState }) {
  const { navigateToEpisode, toast, tc, tp, addEpOpen, setAddEpOpen, splitOpen, setSplitOpen, newEpTitle, setNewEpTitle, adding, lockSettingsOpen, setLockSettingsOpen, defaultLockConfig, setDefaultLockConfig, savingLockConfig, costStatsOpen, setCostStatsOpen, importOpen, setImportOpen, importAssets, setImportAssets, importLoading, setImportLoading, importCategory, setImportCategory, importSearch, setImportSearch, applyingAssetId, setApplyingAssetId, fetchDrama, handleAddEpisode, drama, handleSaveDefaultLockConfig } = state
  return (
    <>
      {/* ── Add Episode Dialog ─────────────────────────────── */}
      {/* 从小说分集对话框 */}
      {drama && (
        <EpisodeSplitDialog
          open={splitOpen}
          onOpenChange={setSplitOpen}
          dramaId={drama.id}
          dramaTitle={drama.title}
          onDone={async (result) => {
            await fetchDrama()
            // 分集完成后直接进入第一集的剧本工作台
            if (result.episodes.length > 0) {
              const first = [...result.episodes].sort((a, b) => a.episodeNumber - b.episodeNumber)[0]
              navigateToEpisode(drama.id, first.id)
            }
          }}
        />
      )}

      <Dialog open={addEpOpen} onOpenChange={setAddEpOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tp('addEpisodeTitle')}</DialogTitle>
            <DialogDescription>{tp('addEpisodeDesc', { title: drama?.title ?? '' })}</DialogDescription>
          </DialogHeader>

          <div className="space-y-2 py-2">
            <label className="text-sm font-medium">{tp('episodeTitleOptional')}</label>
            <Input
              placeholder={tp('episodeTitlePlaceholder')}
              value={newEpTitle}
              onChange={(e) => setNewEpTitle(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAddEpisode()}
            />
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setAddEpOpen(false)}>
              {tc('cancel')}
            </Button>
            <Button onClick={handleAddEpisode} disabled={adding}>
              {adding ? tc('addingShort') : tc('create')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Cost Stats Dialog ────────────────────────────── */}
      {drama && (
        <CostStatsPanel
          dramaId={drama.id}
          open={costStatsOpen}
          onOpenChange={setCostStatsOpen}
        />
      )}

      {/* ── Default Lock Config Dialog ─────────────────────── */}
      <Dialog open={lockSettingsOpen} onOpenChange={setLockSettingsOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Lock className="size-4 text-amber-500" />
              {tp('projectAiConfigLock')}
            </DialogTitle>
            <DialogDescription>
              {tp('projectAiConfigLockDesc')}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <p className="text-xs text-muted-foreground">
              {tp('lockConfigTip')}
            </p>
            <Separator />

            <div className="space-y-3">
              {/* LLM */}
              <div className="flex items-center gap-3">
                <span className="text-sm font-medium w-16 shrink-0">LLM</span>
                <ModelSelector
                  category="llm"
                  value={defaultLockConfig.llm || ''}
                  onChange={(m) => setDefaultLockConfig((prev) => ({ ...prev, llm: m || undefined }))}
                />
                {defaultLockConfig.llm && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="size-6 p-0"
                    onClick={() => setDefaultLockConfig((prev) => { const next = { ...prev }; delete next.llm; return next })}
                  >
                    ×
                  </Button>
                )}
              </div>

              {/* Image */}
              <div className="flex items-center gap-3">
                <span className="text-sm font-medium w-16 shrink-0">{tc('edit')}</span>
                <ModelSelector
                  category="image"
                  value={defaultLockConfig.image || ''}
                  onChange={(m) => setDefaultLockConfig((prev) => ({ ...prev, image: m || undefined }))}
                />
                {defaultLockConfig.image && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="size-6 p-0"
                    onClick={() => setDefaultLockConfig((prev) => { const next = { ...prev }; delete next.image; return next })}
                  >
                    ×
                  </Button>
                )}
              </div>

              {/* Video */}
              <div className="flex items-center gap-3">
                <span className="text-sm font-medium w-16 shrink-0">Video</span>
                <ModelSelector
                  category="video"
                  value={defaultLockConfig.video || ''}
                  onChange={(m) => setDefaultLockConfig((prev) => ({ ...prev, video: m || undefined }))}
                />
                {defaultLockConfig.video && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="size-6 p-0"
                    onClick={() => setDefaultLockConfig((prev) => { const next = { ...prev }; delete next.video; return next })}
                  >
                    ×
                  </Button>
                )}
              </div>

              {/* TTS */}
              <div className="flex items-center gap-3">
                <span className="text-sm font-medium w-16 shrink-0">TTS</span>
                <ModelSelector
                  category="tts"
                  value={defaultLockConfig.tts || ''}
                  onChange={(m) => setDefaultLockConfig((prev) => ({ ...prev, tts: m || undefined }))}
                />
                {defaultLockConfig.tts && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="size-6 p-0"
                    onClick={() => setDefaultLockConfig((prev) => { const next = { ...prev }; delete next.tts; return next })}
                  >
                    ×
                  </Button>
                )}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setLockSettingsOpen(false)}>
              {tc('cancel')}
            </Button>
            <Button onClick={handleSaveDefaultLockConfig} disabled={savingLockConfig}>
              {savingLockConfig ? tc('saving') : tc('save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Import from Library Dialog ────────────────────── */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Library className="size-5 text-primary" />
              {tp('importFromLibrary')}
            </DialogTitle>
            <DialogDescription>
              {tp('importFromLibrary')}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            {/* Filters */}
            <div className="flex items-center gap-2">
              <Select value={importCategory} onValueChange={setImportCategory}>
                <SelectTrigger className="w-28 h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{tc('all')}</SelectItem>
                  <SelectItem value="character">{tp('character')}</SelectItem>
                  <SelectItem value="scene">{tp('scene')}</SelectItem>
                  <SelectItem value="prop">{tp('prop')}</SelectItem>
                </SelectContent>
              </Select>
              <Input
                placeholder={tp('searchAssets')}
                value={importSearch}
                onChange={(e) => setImportSearch(e.target.value)}
                className="h-8 text-xs"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setImportLoading(true)
                    api.assets.list({
                      category: importCategory !== 'all' ? importCategory : undefined,
                      search: importSearch || undefined,
                      limit: 50,
                    }).then((res) => {
                      setImportAssets(res.assets)
                    }).finally(() => setImportLoading(false))
                  }
                }}
              />
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs"
                onClick={() => {
                  setImportLoading(true)
                  api.assets.list({
                    category: importCategory !== 'all' ? importCategory : undefined,
                    search: importSearch || undefined,
                    limit: 50,
                  }).then((res) => {
                    setImportAssets(res.assets)
                  }).finally(() => setImportLoading(false))
                }}
              >
                {tc('search')}
              </Button>
            </div>

            {/* Asset list */}
            <div className="max-h-[50vh] overflow-y-auto space-y-2">
              {importLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="size-5 animate-spin text-muted-foreground" />
                </div>
              ) : importAssets.length === 0 ? (
                <p className="text-center py-8 text-sm text-muted-foreground">
                  {tp('noAssetsTip')}
                </p>
              ) : (
                importAssets.map((asset) => (
                  <div
                    key={asset.id}
                    className="flex items-center gap-3 p-3 rounded-lg border border-border/50 hover:border-primary/40 transition-colors"
                  >
                    {/* Thumbnail */}
                    <div className="size-12 rounded-md overflow-hidden bg-muted/40 flex-shrink-0">
                      {asset.thumbnail ? (
                        <img src={asset.thumbnail} alt={asset.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          {asset.category === 'character' ? (
                            <Users className="size-5 text-muted-foreground/40" />
                          ) : asset.category === 'scene' ? (
                            <MapPin className="size-5 text-muted-foreground/40" />
                          ) : (
                            <Package className="size-5 text-muted-foreground/40" />
                          )}
                        </div>
                      )}
                    </div>
                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium truncate">{asset.name}</span>
                        <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                          {asset.category === 'character' ? tp('character') : asset.category === 'scene' ? tp('scene') : tp('prop')}
                        </Badge>
                      </div>
                      {asset.description && (
                        <p className="text-xs text-muted-foreground truncate">{asset.description}</p>
                      )}
                    </div>
                    {/* Apply button */}
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs gap-1 flex-shrink-0"
                      disabled={applyingAssetId === asset.id}
                      onClick={async () => {
                        setApplyingAssetId(asset.id)
                        try {
                          const result = await api.assets.apply(asset.id, drama!.id)
                          toast({
                            title: tp('importSuccess'),
                            description: tp('importSuccessDesc', { name: result.assetName }),
                          })
                          fetchDrama()
                        } catch (err: any) {
                          toast({ title: tp('importFailed'), description: err.message, variant: 'destructive' })
                        } finally {
                          setApplyingAssetId(null)
                        }
                      }}
                    >
                      {applyingAssetId === asset.id ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <Download className="size-3" />
                      )}
                      {tp('importAction')}
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setImportOpen(false)}>
              {tc('close')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
