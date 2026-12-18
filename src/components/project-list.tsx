'use client'

import { useState } from 'react'
import { useProjectList } from './project-list/use-project-list'
import { ProjectListContent } from './project-list/project-list-content'
import { GENRE_KEYS, GENRE_VALUES, STYLE_ENTRIES, DURATION_OPTIONS, DURATION_KEYS, PLATFORM_ENTRIES } from './project-list/shared'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/components/ui/alert-dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Plus, Film, Upload, Layers, ArrowRight, ArrowLeft, Check, Smartphone, Monitor } from 'lucide-react'
import { UserMenu } from '@/components/user-menu'
import { LanguageSwitcher } from '@/components/language-switcher'
import { ScriptUploadDialog } from '@/components/script-upload-dialog'
import { ModelSelector } from '@/components/model-selector'
import { Input } from '@/components/ui/input'
import type { AiCategory } from '@/lib/ai-config'
import { MODEL_CATEGORY_LABELS } from '@/lib/provider-models'

// ── main component ───────────────────────────────────────────

export function ProjectListView() {
  const { dramas, navigateToProject, navigateToSeries, navigateToEpisode, navigateToSettings, loading, tc, tp, tn, createOpen, setCreateOpen, createStep, setCreateStep, newProjectName, setNewProjectName, contentMode, setContentMode, aspectRatio, setAspectRatio, totalEpisodes, setTotalEpisodes, episodeDuration, setEpisodeDuration, newGenre, setNewGenre, newStyle, setNewStyle, targetPlatform, setTargetPlatform, modelLlm, setModelLlm, modelImage, setModelImage, modelVideo, setModelVideo, modelTts, setModelTts, creating, uploadOpen, setUploadOpen, deleteTarget, setDeleteTarget, deleting, searchQuery, setSearchQuery, genreFilter, setGenreFilter, sortBy, setSortBy, genreOptions, visibleDramas, fetchDramas, resetWizard, handleCreate, handleDelete, perms } = useProjectList()

  return (
    <div className="flex-1 flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-10 border-b border-border/50 bg-background/80 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Film className="size-6 text-primary" />
            <h1 className="text-xl sm:text-2xl font-bold">项目</h1>
            {dramas.length > 0 && (
              <Badge variant="outline" className="text-xs text-muted-foreground border-border/60">
                {tp('projectCount', { count: dramas.length })}
              </Badge>
            )}
            {perms.role !== 'pro' && perms.role !== 'admin' && perms.maxProjects > 0 && (
              <Badge variant="outline" className="text-[10px] text-amber-500 border-amber-500/30 bg-amber-500/10">
                {tp('projectLimit', { current: dramas.length, max: perms.maxProjects })}
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={navigateToSeries}>
              <Layers className="size-4" />
              <span className="hidden sm:inline">{tn('series')}</span>
            </Button>
            <LanguageSwitcher />
            <Button
              variant="outline"
              onClick={() => setUploadOpen(true)}
              disabled={!perms.canCreateProject(dramas.length)}
              className="border-primary/40 text-primary hover:bg-primary/10"
            >
              <Upload className="size-4" />
              <span className="hidden sm:inline">{tn('uploadScript')}</span>
            </Button>
            <Button
              onClick={() => { resetWizard(); setCreateOpen(true) }}
              className="amber-glow"
              disabled={!perms.canCreateProject(dramas.length)}
            >
              <Plus className="size-4" />
              <span className="hidden sm:inline">{tn('newProject')}</span>
            </Button>
            <UserMenu />
          </div>
        </div>
      </header>

      <ProjectListContent dramas={dramas} loading={loading} resetWizard={resetWizard} tp={tp} tc={tc} visibleDramas={visibleDramas} searchQuery={searchQuery} setSearchQuery={setSearchQuery} genreFilter={genreFilter} setGenreFilter={setGenreFilter} sortBy={sortBy} setSortBy={setSortBy} genreOptions={genreOptions} navigateToProject={navigateToProject} setDeleteTarget={setDeleteTarget} setCreateOpen={setCreateOpen} />

      {/* ── Create Dialog — 3-step wizard ─────────────────── */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{tp('newDramaProject')}</DialogTitle>
            <DialogDescription>{tp('newDramaDescription')}</DialogDescription>
          </DialogHeader>

          {/* Step indicator */}
          <div className="flex items-center gap-3 mb-2">
            {(['stepBasics', 'stepModels', 'stepStyle'] as const).map((key, idx) => (
              <div key={key} className="flex items-center gap-2">
                <div className={`size-6 rounded-full flex items-center justify-center text-xs font-medium transition-colors ${
                  idx === createStep
                    ? 'bg-primary text-primary-foreground'
                    : idx < createStep
                    ? 'bg-emerald-500 text-white'
                    : 'bg-muted text-muted-foreground'
                }`}>
                  {idx < createStep ? <Check className="size-3.5" /> : idx + 1}
                </div>
                <div className="flex flex-col leading-tight">
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    {tp('stepIndicator', { number: String(idx + 1).padStart(2, '0') })}
                  </span>
                  <span className={`text-xs ${idx === createStep ? 'text-foreground font-medium' : 'text-muted-foreground'}`}>
                    {tp(key)}
                  </span>
                </div>
                {idx < 2 && <div className="w-8 h-px bg-border mx-1" />}
              </div>
            ))}
          </div>

          {/* Step content */}
          <div className="min-h-[280px] py-2">
            {createStep === 0 && (
              <div className="space-y-4">
                {/* Project Title */}
                <div className="space-y-2">
                  <label className="text-sm font-medium">
                    {tp('projectTitle')} <span className="text-destructive">*</span>
                  </label>
                  <Input
                    placeholder={tp('projectTitlePlaceholder')}
                    value={newProjectName}
                    onChange={(e) => setNewProjectName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newProjectName.trim()) setCreateStep(1)
                    }}
                    autoFocus
                  />
                </div>

                {/* Content Mode */}
                <div className="space-y-2">
                  <label className="text-sm font-medium">{tp('contentMode')}</label>
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-muted/60">
                    {([
                      ['drama', 'modeDrama'],
                      ['narration', 'modeNarration'],
                      ['ad', 'modeAd'],
                    ] as const).map(([value, key]) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setContentMode(value)}
                        className={`text-xs py-2 rounded-md transition-colors ${
                          contentMode === value
                            ? 'bg-background text-foreground shadow-sm font-medium'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {tp(key)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Aspect Ratio */}
                <div className="space-y-2">
                  <label className="text-sm font-medium">{tp('aspectRatio')}</label>
                  <div className="grid grid-cols-2 gap-2">
                    {([
                      ['9:16', 'portrait', Smartphone],
                      ['16:9', 'landscape', Monitor],
                    ] as const).map(([value, key, Icon]) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setAspectRatio(value)}
                        className={`flex items-center justify-center gap-2 py-2.5 rounded-md border text-sm transition-colors ${
                          aspectRatio === value
                            ? 'border-primary bg-primary/10 text-primary font-medium'
                            : 'border-border text-muted-foreground hover:text-foreground hover:bg-muted/40'
                        }`}
                      >
                        <Icon className="size-4" />
                        {tp(key)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Total Episodes + Episode Duration */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium">{tp('totalEpisodes')}</label>
                    <Input
                      type="number"
                      min={1}
                      max={999}
                      value={totalEpisodes}
                      onChange={(e) => {
                        const v = parseInt(e.target.value, 10)
                        setTotalEpisodes(Number.isFinite(v) && v > 0 ? v : 1)
                      }}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium">{tp('episodeDuration')}</label>
                    <Select value={episodeDuration} onValueChange={setEpisodeDuration}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {DURATION_OPTIONS.map((value, i) => (
                          <SelectItem key={value} value={value}>
                            {tp(DURATION_KEYS[i])}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            )}

            {createStep === 1 && (
              <div className="space-y-4">
                <div>
                  <h4 className="text-sm font-medium">{tp('models')}</h4>
                  <p className="text-xs text-muted-foreground mt-0.5">{tp('modelsDescription')}</p>
                </div>
                {([
                  ['llm', modelLlm, setModelLlm],
                  ['image', modelImage, setModelImage],
                  ['video', modelVideo, setModelVideo],
                  ['tts', modelTts, setModelTts],
                ] as const).map(([category, value, setter]) => (
                  <div key={category} className="flex items-center justify-between gap-3 py-2 border-b border-border/40 last:border-0">
                    <div className="flex flex-col">
                      <span className="text-sm font-medium">{MODEL_CATEGORY_LABELS[category]}</span>
                    </div>
                    <ModelSelector
                      category={category as AiCategory}
                      value={value}
                      onChange={setter}
                    />
                  </div>
                ))}
                {(!modelLlm || !modelImage || !modelVideo || !modelTts) && (
                  <div className="rounded-md bg-muted/40 p-3 text-xs text-muted-foreground">
                    尚未配置的用途可以留空，仍可创建项目。前往设置页的 Models 配置默认模型后，可在这里选择。
                    <Button variant="link" size="sm" className="h-auto p-0 ml-1 text-xs" onClick={() => { setCreateOpen(false); navigateToSettings() }}>
                      前往设置
                    </Button>
                  </div>
                )}
              </div>
            )}

            {createStep === 2 && (
              <div className="space-y-4">
                {/* Genre */}
                <div className="space-y-2">
                  <label className="text-sm font-medium">{tp('genre')}</label>
                  <Select value={newGenre} onValueChange={setNewGenre}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {GENRE_KEYS.map((key, i) => (
                        <SelectItem key={GENRE_VALUES[i]} value={GENRE_VALUES[i]}>
                          {tp(key)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Visual Style */}
                <div className="space-y-2">
                  <label className="text-sm font-medium">{tp('visualStyle')}</label>
                  <Select value={newStyle} onValueChange={setNewStyle}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STYLE_ENTRIES.map(([value, key]) => (
                        <SelectItem key={value} value={value}>
                          {tp(key)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Target Platform */}
                <div className="space-y-2">
                  <label className="text-sm font-medium">{tp('targetPlatform')}</label>
                  <Select value={targetPlatform} onValueChange={setTargetPlatform}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PLATFORM_ENTRIES.map(([value, key]) => (
                        <SelectItem key={value} value={value}>
                          {tp(key)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              {tc('cancel')}
            </Button>
            {createStep > 0 && (
              <Button
                variant="outline"
                onClick={() => setCreateStep((s) => Math.max(0, s - 1))}
                disabled={creating}
              >
                <ArrowLeft className="size-4" />
                {tc('back')}
              </Button>
            )}
            {createStep < 2 ? (
              <Button
                onClick={() => setCreateStep((s) => Math.min(2, s + 1))}
                disabled={createStep === 0 ? !newProjectName.trim() : false}
              >
                {tc('next')}
                <ArrowRight className="size-4" />
              </Button>
            ) : (
              <Button onClick={handleCreate} disabled={!newProjectName.trim() || creating}>
                {creating ? tc('creating') : tp('createProject')}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Script Upload Dialog ───────────────────────────── */}
      <ScriptUploadDialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        onSuccess={fetchDramas}
      />

      {/* ── Delete Confirmation Dialog ──────────────────────── */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tp('deleteConfirm')}</AlertDialogTitle>
            <AlertDialogDescription>
              {tp('deleteWarning', { title: deleteTarget?.title ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tc('cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleting}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {deleting ? tc('deleting') : tp('deleteConfirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
