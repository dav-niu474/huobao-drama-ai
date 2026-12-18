import type { AssetWorkbenchModel } from './use-asset-workbench'
import { TYPE_COLORS, TYPE_LABELS, type AssetType } from './types'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Progress } from '@/components/ui/progress'
import { Textarea } from '@/components/ui/textarea'
import { Separator } from '@/components/ui/separator'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { SortKey } from './types'
import { Loader2, Download, RotateCcw, Palette, Check, Sparkles, ImageIcon, Play, Filter, FolderOpen, Zap, X, Search, LayoutGrid, List, Plus, Users, RefreshCw, ChevronLeft, ChevronRight, Pencil } from 'lucide-react'

export function WorkbenchDialogs({ workbench }: { workbench: AssetWorkbenchModel }) {
  const { navigateToProject, navigateToScriptWorkbench, selectedDramaId, currentDrama, leftCollapsed, setLeftCollapsed, typeFilter, setTypeFilter, searchQuery, setSearchQuery, viewMode, setViewMode, sortKey, setSortKey, extracting, assetStatus, artStyles, selectedStyle, setSelectedStyle, applyingStyle, polishing, batchProgress, imageSize, setImageSize, detailAsset, setDetailAsset, editPrompt, setEditPrompt, isEditing, setIsEditing, showAddDialog, setShowAddDialog, addType, setAddType, addName, setAddName, addDescription, setAddDescription, showHireDialog, setShowHireDialog, readyActors, selectedActorId, setSelectedActorId, hireRoleName, setHireRoleName, hireRole, setHireRole, loadingActors, hiringActor, counts, filteredAssets, loadDrama, loadExtractStatus, handleExtractAll, handleReExtract, handleApplyStyle, handlePolishAll, handleBatchGenerate, handleGenerateSingle, handleDeleteAsset, handleAddManual, handleOpenDetail, handleSavePrompt, openHireDialog, hireActor } = workbench
  return (
    <>
      {/* ── Asset Detail Dialog ── */}
      <Dialog open={!!detailAsset} onOpenChange={(open) => !open && setDetailAsset(null)}>
        <DialogContent className="max-w-lg">
          {detailAsset && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  {(() => {
                    const Icon = TYPE_COLORS[detailAsset.type].icon
                    return <Icon className="size-4" />
                  })()}
                  {detailAsset.name}
                  <Badge
                    variant="outline"
                    className={`text-[10px] px-1.5 py-0 ${TYPE_COLORS[detailAsset.type].text} ${TYPE_COLORS[detailAsset.type].border}`}
                  >
                    {TYPE_LABELS[detailAsset.type]}
                  </Badge>
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                {/* Image */}
                {detailAsset.imageUrl ? (
                  <div className="rounded-lg overflow-hidden border border-border/50 bg-muted/30">
                    <img
                      src={detailAsset.imageUrl}
                      alt={detailAsset.name}
                      className="w-full max-h-64 object-contain"
                    />
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-border/50 bg-muted/20 h-40 flex items-center justify-center">
                    <div className="text-center">
                      <ImageIcon className="size-8 mx-auto text-muted-foreground/30" />
                      <p className="text-xs text-muted-foreground mt-1">暂无图片</p>
                    </div>
                  </div>
                )}

                {/* Description */}
                <div>
                  <div className="text-xs font-medium text-muted-foreground mb-1">描述</div>
                  <p className="text-sm leading-relaxed">
                    {detailAsset.description || '暂无描述'}
                  </p>
                </div>

                {/* Episode tags */}
                {detailAsset.episodeIds && (
                  <div>
                    <div className="text-xs font-medium text-muted-foreground mb-1">出现集数</div>
                    <div className="flex flex-wrap gap-1">
                      {(() => {
                        try {
                          const ids = JSON.parse(detailAsset.episodeIds)
                          if (Array.isArray(ids)) {
                            return ids.map((id: string, idx: number) => (
                              <Badge key={id} variant="secondary" className="text-[10px] px-1.5 py-0">
                                E{idx + 1}
                              </Badge>
                            ))
                          }
                        } catch {}
                        return <span className="text-xs text-muted-foreground">—</span>
                      })()}
                    </div>
                  </div>
                )}

                {/* Image Prompt (editable) */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <div className="text-xs font-medium text-muted-foreground">图片提示词</div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="size-6 p-0"
                      onClick={() => setIsEditing(!isEditing)}
                    >
                      {isEditing ? <Check className="size-3" /> : <Pencil className="size-3" />}
                    </Button>
                  </div>
                  {isEditing ? (
                    <Textarea
                      value={editPrompt}
                      onChange={(e) => setEditPrompt(e.target.value)}
                      className="min-h-[100px] text-xs font-mono"
                      placeholder="输入图片提示词..."
                    />
                  ) : (
                    <p className="text-xs text-muted-foreground bg-muted/30 rounded-md p-2 max-h-32 overflow-y-auto">
                      {detailAsset.imagePrompt || '暂无提示词'}
                    </p>
                  )}
                </div>
              </div>
              <DialogFooter className="gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs gap-1"
                  onClick={() => handleGenerateSingle(detailAsset)}
                >
                  <RefreshCw className="size-3" />
                  生成图片
                </Button>
                {isEditing && (
                  <Button
                    size="sm"
                    className="text-xs gap-1"
                    onClick={handleSavePrompt}
                  >
                    <Check className="size-3" />
                    保存提示词
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={showHireDialog} onOpenChange={setShowHireDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>雇佣演员</DialogTitle></DialogHeader>
          {loadingActors ? <div className="py-8 text-center text-sm text-muted-foreground">加载演员中...</div> : readyActors.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">暂无可雇佣演员，请先去资产库建模。</div>
          ) : <div className="space-y-4">
            <ScrollArea className="max-h-64"><div className="space-y-2 pr-3">{readyActors.map((actor) => {
              const image = actor.imageUrl || actor.portraitUrl
              const completeness = actor.completeness ?? actor.completenessScore
              return <button key={actor.id} type="button" onClick={() => setSelectedActorId(actor.id)} className={`w-full flex items-center gap-3 rounded-md border p-2 text-left ${selectedActorId === actor.id ? 'border-primary bg-primary/5' : 'border-border'}`}>
                {image ? <img src={image} alt="" className="size-12 rounded object-cover" /> : <div className="size-12 rounded bg-muted flex items-center justify-center"><Users className="size-5" /></div>}
                <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{actor.name}</span><span className="block truncate text-xs text-muted-foreground">{actor.temperament || actor.personality || '气质未填写'}</span><span className="text-xs text-muted-foreground">完整度：{completeness == null ? '—' : `${completeness}%`}</span></span>
                {selectedActorId === actor.id && <Check className="size-4 text-primary" />}
              </button>
            })}</div></ScrollArea>
            <Input placeholder="角色名（可选）" value={hireRoleName} onChange={(e) => setHireRoleName(e.target.value)} />
            <Select value={hireRole} onValueChange={setHireRole}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="主角">主角</SelectItem><SelectItem value="配角">配角</SelectItem><SelectItem value="反派">反派</SelectItem><SelectItem value="群众">群众</SelectItem></SelectContent></Select>
          </div>}
          <DialogFooter><Button variant="outline" onClick={() => setShowHireDialog(false)}>取消</Button><Button disabled={!selectedActorId || loadingActors || hiringActor} onClick={hireActor}>{hiringActor ? '雇佣中...' : '确认雇佣'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Add Manual Dialog ── */}
      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>手动添加素材</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <div className="text-xs font-medium text-muted-foreground mb-1">类型</div>
              <Select value={addType} onValueChange={(v) => setAddType(v as AssetType)}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="character">角色</SelectItem>
                  <SelectItem value="scene">场景</SelectItem>
                  <SelectItem value="prop">道具</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <div className="text-xs font-medium text-muted-foreground mb-1">名称</div>
              <Input
                className="h-8 text-xs"
                placeholder={addType === 'scene' ? '场景地点' : '素材名称'}
                value={addName}
                onChange={(e) => setAddName(e.target.value)}
              />
            </div>
            <div>
              <div className="text-xs font-medium text-muted-foreground mb-1">描述</div>
              <Textarea
                className="text-xs min-h-[60px]"
                placeholder="外观描述..."
                value={addDescription}
                onChange={(e) => setAddDescription(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              className="text-xs"
              onClick={() => setShowAddDialog(false)}
            >
              取消
            </Button>
            <Button
              size="sm"
              className="text-xs gap-1"
              onClick={handleAddManual}
              disabled={!addName.trim()}
            >
              <Plus className="size-3" />
              添加
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
