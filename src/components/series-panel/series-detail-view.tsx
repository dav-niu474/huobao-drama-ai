'use client'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Layers, Plus, Film, ArrowLeft, Trash2, Edit3, Globe2, CheckCircle2, AlertTriangle, Loader2, BookOpen, GripVertical, X, Search } from 'lucide-react'
import { ROLE_OPTIONS } from './types'
import type { SeriesPanelState } from './use-series-panel'

export function SeriesDetailView({ state }: { state: SeriesPanelState }) {
  const { t, tc, selectedSeries, setSelectedSeries, consistencyResult, setConsistencyResult, checkingConsistency, handleEdit, handleConsistencyCheck, setDeleteTarget, editingWorldDoc, setEditingWorldDoc, worldDocValue, setWorldDocValue, handleSaveWorldDoc, savingWorldDoc, handleOpenAddDrama, handleRemoveDrama, editOpen, setEditOpen, editTitle, setEditTitle, editDescription, setEditDescription, saving, handleSave, deleteTarget, deleting, addDramaOpen, setAddDramaOpen, searchDrama, setSearchDrama, availableDramas, selectedDramaId, setSelectedDramaId, addDramaRole, setAddDramaRole, addingDrama, handleDelete, handleAddDrama } = state

  if (!selectedSeries) return null
  return (
    <div className="flex-1 flex flex-col">
      <header className="sticky top-0 z-10 border-b border-border/50 bg-background/80 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => { setSelectedSeries(null); setConsistencyResult(null); }} className="text-muted-foreground hover:text-foreground -ml-2">
                <ArrowLeft className="size-4" />
              </Button>
              <Layers className="size-5 text-primary" />
              <h1 className="text-xl font-bold">{selectedSeries.title}</h1>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => handleEdit(selectedSeries)} className="gap-1">
                <Edit3 className="size-3.5" />
                <span className="hidden sm:inline">{t('editSeries')}</span>
              </Button>
              <Button variant="outline" size="sm" onClick={handleConsistencyCheck} disabled={checkingConsistency} className="gap-1">
                {checkingConsistency ? <Loader2 className="size-3.5 animate-spin" /> : <Globe2 className="size-3.5" />}
                <span className="hidden sm:inline">{t('checkConsistency')}</span>
              </Button>
              <Button variant="outline" size="sm" onClick={() => setDeleteTarget(selectedSeries)} className="gap-1 text-destructive hover:text-destructive">
                <Trash2 className="size-3.5" />
                <span className="hidden sm:inline">{t('deleteSeries')}</span>
              </Button>
            </div>
          </div>
          {selectedSeries.description && (
            <p className="text-sm text-muted-foreground mt-2 line-clamp-2">{selectedSeries.description}</p>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-6 space-y-6">
        {/* World Building Document */}
        <Card className="border-border/60">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <BookOpen className="size-4 text-primary" />
                {t('worldBuildingDoc')}
              </CardTitle>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setWorldDocValue(selectedSeries.worldBuildingDoc || '')
                  setEditingWorldDoc(true)
                }}
              >
                <Edit3 className="size-3.5" />
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {editingWorldDoc ? (
              <div className="space-y-3">
                <Textarea
                  value={worldDocValue}
                  onChange={(e) => setWorldDocValue(e.target.value)}
                  placeholder={t('worldBuildingPlaceholder')}
                  rows={8}
                  className="text-sm"
                />
                <div className="flex justify-end gap-2">
                  <Button variant="outline" size="sm" onClick={() => setEditingWorldDoc(false)}>{tc('cancel')}</Button>
                  <Button size="sm" onClick={handleSaveWorldDoc} disabled={savingWorldDoc}>
                    {savingWorldDoc ? <Loader2 className="size-3.5 animate-spin mr-1" /> : null}
                    {tc('save')}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="text-sm text-muted-foreground whitespace-pre-wrap min-h-[60px]">
                {selectedSeries.worldBuildingDoc || t('worldBuildingPlaceholder')}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Consistency Check Result */}
        {consistencyResult && (
          <Card className={`border-2 ${consistencyResult.passed ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-amber-500/30 bg-amber-500/5'}`}>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-2">
                {consistencyResult.passed ? (
                  <CheckCircle2 className="size-5 text-emerald-500" />
                ) : (
                  <AlertTriangle className="size-5 text-amber-500" />
                )}
                <span className="font-medium text-sm">
                  {consistencyResult.passed ? t('consistencyPassed') : t('consistencyIssues', { count: consistencyResult.issues.length })}
                </span>
              </div>
              {consistencyResult.issues.length > 0 && (
                <div className="space-y-2 mt-2">
                  {consistencyResult.issues.map((issue, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-xs">
                      <AlertTriangle className="size-3.5 text-amber-500 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-foreground">{issue.description}</p>
                        <p className="text-muted-foreground">{t('affectedDramas', { dramas: issue.dramas.join(', ') })}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Member Dramas */}
        <Card className="border-border/60">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Film className="size-4 text-primary" />
                {t('memberDramas')}
                <Badge variant="secondary" className="text-[10px]">{selectedSeries.members.length}</Badge>
              </CardTitle>
              <Button size="sm" onClick={handleOpenAddDrama} className="amber-glow gap-1">
                <Plus className="size-3.5" />
                {t('addDrama')}
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {selectedSeries.members.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground text-sm">
                {t('noMemberDramas')}
              </div>
            ) : (
              <div className="space-y-2">
                {selectedSeries.members.map((member) => (
                  <div
                    key={member.id}
                    className="flex items-center gap-3 p-3 rounded-lg border border-border/50 bg-card/50 hover:bg-card/80 transition-colors"
                  >
                    <GripVertical className="size-4 text-muted-foreground/40 cursor-grab" />
                    {/* Drama info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sm truncate">{member.drama.title}</span>
                        <Badge variant="outline" className="text-[9px] px-1.5 py-0">
                          {ROLE_OPTIONS.find(r => r.value === member.role)?.value || member.role}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 text-xs text-muted-foreground">
                        <span>#{member.order + 1}</span>
                        {member.drama.genre && <span>{member.drama.genre}</span>}
                      </div>
                    </div>
                    {/* Remove button */}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-muted-foreground hover:text-destructive shrink-0"
                      onClick={() => handleRemoveDrama(member.dramaId)}
                    >
                      <X className="size-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </main>

      {/* Edit Dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('editSeries')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <label className="text-sm font-medium">{t('seriesName')} <span className="text-destructive">*</span></label>
              <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">{t('seriesDescription')}</label>
              <Textarea value={editDescription} onChange={(e) => setEditDescription(e.target.value)} rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>{tc('cancel')}</Button>
            <Button onClick={handleSave} disabled={!editTitle.trim() || saving}>
              {saving ? <Loader2 className="size-4 animate-spin mr-2" /> : null}
              {tc('save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('deleteConfirm')}</AlertDialogTitle>
            <AlertDialogDescription>{t('deleteWarning')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tc('cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={deleting} className="bg-destructive text-white hover:bg-destructive/90">
              {deleting ? <Loader2 className="size-4 animate-spin mr-2" /> : null}
              {deleting ? tc('deleting') : tc('delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Add Drama Dialog */}
      <Dialog open={addDramaOpen} onOpenChange={setAddDramaOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('addDramaToSeries')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                placeholder={t('selectDrama')}
                value={searchDrama}
                onChange={(e) => setSearchDrama(e.target.value)}
                className="pl-9"
              />
            </div>

            {/* Drama list */}
            <div className="max-h-64 overflow-y-auto space-y-1">
              {availableDramas
                .filter((d: any) => !searchDrama || d.title.toLowerCase().includes(searchDrama.toLowerCase()))
                .map((drama: any) => (
                  <div
                    key={drama.id}
                    className={`flex items-center gap-3 p-2.5 rounded-lg border cursor-pointer transition-all ${
                      selectedDramaId === drama.id ? 'border-primary/50 bg-primary/5' : 'border-border/40 hover:border-border/80'
                    }`}
                    onClick={() => setSelectedDramaId(drama.id)}
                  >
                    <Film className="size-4 text-muted-foreground shrink-0" />
                    <div className="flex-1 min-w-0">
                      <span className="text-sm font-medium truncate block">{drama.title}</span>
                      {drama.genre && <span className="text-xs text-muted-foreground">{drama.genre}</span>}
                    </div>
                    {selectedDramaId === drama.id && <CheckCircle2 className="size-4 text-primary shrink-0" />}
                  </div>
                ))}
              {availableDramas.filter((d: any) => !searchDrama || d.title.toLowerCase().includes(searchDrama.toLowerCase())).length === 0 && (
                <p className="text-center py-4 text-sm text-muted-foreground">{t('noSeriesAvailable')}</p>
              )}
            </div>

            {/* Role selection */}
            <div className="space-y-2">
              <label className="text-sm font-medium">{t('role')}</label>
              <Select value={addDramaRole} onValueChange={setAddDramaRole}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLE_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {t(opt.labelKey)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddDramaOpen(false)}>{tc('cancel')}</Button>
            <Button onClick={handleAddDrama} disabled={!selectedDramaId || addingDrama}>
              {addingDrama ? <Loader2 className="size-4 animate-spin mr-2" /> : <Plus className="size-4 mr-2" />}
              {t('addDrama')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
