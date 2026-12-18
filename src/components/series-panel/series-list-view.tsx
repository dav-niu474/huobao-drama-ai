'use client'

import { motion } from 'framer-motion'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog'
import { Separator } from '@/components/ui/separator'
import { Layers, Plus, Film, ArrowLeft, Loader2 } from 'lucide-react'
import { UserMenu } from '@/components/user-menu'
import { LanguageSwitcher } from '@/components/language-switcher'
import type { SeriesPanelState } from './use-series-panel'

export function SeriesListView({ state }: { state: SeriesPanelState }) {
  const { navigateToProjects, t, tc, tn, seriesList, loading, editOpen, setEditOpen, editMode, editTitle, setEditTitle, editDescription, setEditDescription, editWorldDoc, setEditWorldDoc, saving, handleCreate, handleSave, fetchSeriesDetail } = state

  return (
      <div className="flex-1 flex flex-col">
        <header className="sticky top-0 z-10 border-b border-border/50 bg-background/80 backdrop-blur-md">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Button variant="ghost" size="sm" onClick={navigateToProjects} className="text-muted-foreground hover:text-foreground -ml-2">
                <ArrowLeft className="size-4" />
                <span className="hidden sm:inline">{tn('backToProjects')}</span>
              </Button>
              <Separator orientation="vertical" className="h-5" />
              <Layers className="size-5 text-primary" />
              <h1 className="text-xl font-bold">{t('title')}</h1>
              {seriesList.length > 0 && (
                <Badge variant="secondary" className="text-xs">
                  {seriesList.length}
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-2">
              <LanguageSwitcher />
              <Button onClick={handleCreate} className="amber-glow">
                <Plus className="size-4" />
                <span className="hidden sm:inline">{t('createSeries')}</span>
              </Button>
              <UserMenu />
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 py-6">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <Card key={i} className="overflow-hidden py-0 gap-0">
                  <div className="h-32 shimmer" />
                  <CardContent className="p-4 space-y-2">
                    <div className="h-5 w-3/4 shimmer rounded" />
                    <div className="h-4 w-1/2 shimmer rounded" />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : seriesList.length === 0 ? (
            <div className="flex items-center justify-center py-24">
              <Card
                className="w-full max-w-sm border-dashed border-2 border-border/50 hover:border-primary/40 transition-colors cursor-pointer py-0 gap-0"
                onClick={handleCreate}
              >
                <CardContent className="p-8 flex flex-col items-center gap-4 text-muted-foreground">
                  <div className="size-14 rounded-full bg-muted flex items-center justify-center">
                    <Layers className="size-7 text-primary" />
                  </div>
                  <p className="text-sm font-medium">{t('createFirstSeries')}</p>
                  <p className="text-xs opacity-70">{t('noSeries')}</p>
                </CardContent>
              </Card>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {seriesList.map((series) => (
                <motion.div key={series.id} whileHover={{ y: -4 }}>
                  <Card
                    className="cursor-pointer group border-border/60 hover:border-primary/60 hover:shadow-lg transition-all duration-300 py-0 gap-0 overflow-hidden"
                    onClick={() => fetchSeriesDetail(series.id)}
                  >
                    {/* Cover */}
                    <div className="h-32 bg-gradient-to-br from-primary/10 via-primary/5 to-background flex items-center justify-center">
                      {series.coverImage ? (
                        <img src={series.coverImage} alt={series.title} className="w-full h-full object-cover" />
                      ) : (
                        <Layers className="size-10 text-primary/30" />
                      )}
                    </div>
                    <CardContent className="p-4">
                      <h3 className="text-base font-semibold line-clamp-1">{series.title}</h3>
                      {series.description && (
                        <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{series.description}</p>
                      )}
                      <div className="flex items-center gap-2 mt-2">
                        <Badge variant="secondary" className="text-[10px]">
                          <Film className="size-3 mr-1" />
                          {t('dramaCount', { count: series.members.length })}
                        </Badge>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              ))}
            </div>
          )}
        </main>

        {/* Create Dialog */}
        <Dialog open={editOpen} onOpenChange={setEditOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editMode === 'create' ? t('createSeries') : t('editSeries')}</DialogTitle>
              <DialogDescription>
                {editMode === 'create' ? '' : ''}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <label className="text-sm font-medium">
                  {t('seriesName')} <span className="text-destructive">*</span>
                </label>
                <Input
                  placeholder={t('enterSeriesName')}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSave()}
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">{t('seriesDescription')}</label>
                <Textarea
                  placeholder={t('seriesDescription')}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  rows={3}
                />
              </div>
              {editMode === 'create' && (
                <div className="space-y-2">
                  <label className="text-sm font-medium">{t('worldBuildingDoc')}</label>
                  <Textarea
                    placeholder={t('worldBuildingPlaceholder')}
                    value={editWorldDoc}
                    onChange={(e) => setEditWorldDoc(e.target.value)}
                    rows={5}
                  />
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditOpen(false)}>{tc('cancel')}</Button>
              <Button onClick={handleSave} disabled={!editTitle.trim() || saving}>
                {saving ? <Loader2 className="size-4 animate-spin mr-2" /> : null}
                {saving ? tc('saving') : tc('save')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
  )
}
