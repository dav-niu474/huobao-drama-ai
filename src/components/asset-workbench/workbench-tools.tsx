import type { AssetWorkbenchModel } from './use-asset-workbench'
import { TYPE_LABELS, type TypeFilter } from './types'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Progress } from '@/components/ui/progress'
import { Textarea } from '@/components/ui/textarea'
import { Separator } from '@/components/ui/separator'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Loader2, Download, RotateCcw, Palette, Check, Sparkles, ImageIcon, Play, Filter, FolderOpen, Zap, X, Search, LayoutGrid, List, Plus, Users, RefreshCw, ChevronLeft, ChevronRight } from 'lucide-react'

export function WorkbenchTools({ workbench }: { workbench: AssetWorkbenchModel }) {
  const { navigateToProject, navigateToScriptWorkbench, selectedDramaId, currentDrama, leftCollapsed, setLeftCollapsed, typeFilter, setTypeFilter, searchQuery, setSearchQuery, viewMode, setViewMode, sortKey, setSortKey, extracting, assetStatus, artStyles, selectedStyle, setSelectedStyle, applyingStyle, polishing, batchProgress, imageSize, setImageSize, detailAsset, setDetailAsset, editPrompt, setEditPrompt, isEditing, setIsEditing, showAddDialog, setShowAddDialog, addType, setAddType, addName, setAddName, addDescription, setAddDescription, showHireDialog, setShowHireDialog, readyActors, selectedActorId, setSelectedActorId, hireRoleName, setHireRoleName, hireRole, setHireRole, loadingActors, hiringActor, counts, filteredAssets, loadDrama, loadExtractStatus, handleExtractAll, handleReExtract, handleApplyStyle, handlePolishAll, handleBatchGenerate, handleGenerateSingle, handleDeleteAsset, handleAddManual, handleOpenDetail, handleSavePrompt, openHireDialog, hireActor } = workbench
  const getExtractStatusBadge = () => {
    if (!assetStatus) return null
    const status = assetStatus.assetStatus
    if (status === 'ready') {
      return (
        <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-emerald-600 border-emerald-300">
          <Check className="size-3 mr-0.5" />
          已提取
        </Badge>
      )
    }
    if (status === 'partial') {
      return (
        <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-amber-600 border-amber-300">
          部分
        </Badge>
      )
    }
    if (status === 'extracting') {
      return (
        <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-blue-600 border-blue-300">
          <Loader2 className="size-3 mr-0.5 animate-spin" />
          提取中
        </Badge>
      )
    }
    return (
      <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-muted-foreground">
        待提取
      </Badge>
    )
  }

  return (
    <>
        {/* ── 左工具面板 (slide-out drawer on < lg) ── */}
        <div
          className={`shrink-0 border-r border-border flex flex-col transition-all duration-200 ${
            leftCollapsed ? 'w-10' : 'w-80'
          } hidden lg:flex`}
        >
          {leftCollapsed ? (
            <div className="flex flex-col items-center py-2 gap-2">
              <Button
                variant="ghost"
                size="sm"
                className="size-8 p-0"
                onClick={() => setLeftCollapsed(false)}
              >
                <ChevronRight className="size-4" />
              </Button>
              <div className="mt-2 [writing-mode:vertical-rl] text-xs text-muted-foreground">
                工具面板
              </div>
            </div>
          ) : (
            <>
              {/* 面板头 */}
              <div className="flex items-center justify-between px-3 py-2 border-b border-border">
                <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                  <Zap className="size-3 text-amber-500" />
                  工具面板
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="size-6 p-0"
                  onClick={() => setLeftCollapsed(true)}
                >
                  <ChevronLeft className="size-3.5" />
                </Button>
              </div>

              <ScrollArea className="flex-1">
                <div className="p-3 space-y-4">
                  {/* 1. Extract Actions */}
                  <section>
                    <div className="text-xs font-medium text-muted-foreground mb-2 flex items-center gap-1.5">
                      <FolderOpen className="size-3" />
                      素材提取
                      {getExtractStatusBadge()}
                    </div>
                    <div className="space-y-1.5">
                      <Button
                        size="sm"
                        className="w-full h-7 text-xs gap-1.5"
                        onClick={handleExtractAll}
                        disabled={extracting}
                      >
                        {extracting ? (
                          <Loader2 className="size-3 animate-spin" />
                        ) : (
                          <Download className="size-3" />
                        )}
                        提取全部素材
                      </Button>
                      {assetStatus && assetStatus.assetStatus !== 'pending' && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="w-full h-7 text-xs gap-1.5"
                          onClick={handleReExtract}
                          disabled={extracting}
                        >
                          <RotateCcw className="size-3" />
                          重新提取
                        </Button>
                      )}
                    </div>
                    {assetStatus && (
                      <div className="mt-2 text-[10px] text-muted-foreground space-y-0.5">
                        <div>角色: {assetStatus.totalCharacters} · 场景: {assetStatus.totalScenes} · 道具: {assetStatus.totalProps}</div>
                        {assetStatus.lastExtractionAt && (
                          <div>上次提取: {new Date(assetStatus.lastExtractionAt).toLocaleString()}</div>
                        )}
                      </div>
                    )}
                  </section>

                  <Separator />

                  {/* 2. Type Filter */}
                  <section>
                    <div className="text-xs font-medium text-muted-foreground mb-2 flex items-center gap-1.5">
                      <Filter className="size-3" />
                      类型筛选
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(['all', 'character', 'scene', 'prop'] as TypeFilter[]).map((type) => {
                        const count = type === 'all' ? counts.all : counts[type]
                        const isActive = typeFilter === type
                        const label = type === 'all' ? '全部' : TYPE_LABELS[type]
                        return (
                          <button
                            key={type}
                            className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors border ${
                              isActive
                                ? 'bg-amber-500/15 text-amber-600 border-amber-500/30'
                                : 'bg-muted/50 text-muted-foreground border-transparent hover:bg-muted'
                            }`}
                            onClick={() => setTypeFilter(type)}
                          >
                            {label} ({count})
                          </button>
                        )
                      })}
                    </div>
                  </section>

                  <Separator />

                  {/* 3. Style Selector */}
                  <section>
                    <div className="text-xs font-medium text-muted-foreground mb-2 flex items-center gap-1.5">
                      <Palette className="size-3" />
                      艺术风格
                      {selectedStyle && (
                        <Badge variant="outline" className="text-[9px] px-1 py-0 text-amber-600 border-amber-300 ml-auto">
                          已选
                        </Badge>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 max-h-64 overflow-y-auto">
                      {artStyles.map((style) => (
                        <button
                          key={style.key}
                          className={`relative p-2 rounded-lg border text-left transition-all hover:bg-muted/50 ${
                            selectedStyle === style.key
                              ? 'border-amber-500 bg-amber-500/10 ring-1 ring-amber-500/30'
                              : 'border-border/50'
                          }`}
                          onClick={() => setSelectedStyle(style.key)}
                        >
                          {/* Style thumbnail or icon placeholder */}
                          <div className="size-full min-h-[40px] rounded-md bg-gradient-to-br from-muted/80 to-muted/40 flex items-center justify-center mb-1.5">
                            <Palette className="size-4 text-muted-foreground/60" />
                          </div>
                          <div className="text-[10px] font-medium leading-tight truncate">
                            {style.name}
                          </div>
                          {selectedStyle === style.key && (
                            <div className="absolute top-1 right-1 size-4 rounded-full bg-amber-500 flex items-center justify-center">
                              <Check className="size-2.5 text-white" />
                            </div>
                          )}
                        </button>
                      ))}
                    </div>
                    <div className="mt-2 space-y-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full h-7 text-xs gap-1.5"
                        onClick={handleApplyStyle}
                        disabled={!selectedStyle || applyingStyle}
                      >
                        {applyingStyle ? (
                          <Loader2 className="size-3 animate-spin" />
                        ) : (
                          <Check className="size-3" />
                        )}
                        应用风格
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full h-7 text-xs gap-1.5"
                        onClick={handlePolishAll}
                        disabled={polishing}
                      >
                        {polishing ? (
                          <Loader2 className="size-3 animate-spin" />
                        ) : (
                          <Sparkles className="size-3" />
                        )}
                        润色全部提示词
                      </Button>
                    </div>
                  </section>

                  <Separator />

                  {/* 4. Batch Generate */}
                  <section>
                    <div className="text-xs font-medium text-muted-foreground mb-2 flex items-center gap-1.5">
                      <ImageIcon className="size-3" />
                      批量生成
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-muted-foreground w-10 shrink-0">比例</span>
                        <Select value={imageSize} onValueChange={setImageSize}>
                          <SelectTrigger className="h-7 text-xs flex-1">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="1:1">1:1 方形</SelectItem>
                            <SelectItem value="3:4">3:4 竖版</SelectItem>
                            <SelectItem value="4:3">4:3 横版</SelectItem>
                            <SelectItem value="9:16">9:16 手机</SelectItem>
                            <SelectItem value="16:9">16:9 宽屏</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <Button
                        size="sm"
                        className="w-full h-7 text-xs gap-1.5"
                        onClick={handleBatchGenerate}
                        disabled={batchProgress.active || filteredAssets.length === 0}
                      >
                        {batchProgress.active ? (
                          <Loader2 className="size-3 animate-spin" />
                        ) : (
                          <Play className="size-3" />
                        )}
                        生成选中素材
                      </Button>
                      {batchProgress.active && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                            <span>进度</span>
                            <span>{batchProgress.current}/{batchProgress.total}</span>
                          </div>
                          <Progress
                            value={
                              batchProgress.total > 0
                                ? (batchProgress.current / batchProgress.total) * 100
                                : 0
                            }
                            className="h-1.5"
                          />
                        </div>
                      )}
                    </div>
                  </section>
                </div>
              </ScrollArea>
            </>
          )}
        </div>

        {/* ── Mobile drawer for left tool panel (< lg) ── */}
        {!leftCollapsed && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <div className="flex-1 bg-black/50" onClick={() => setLeftCollapsed(true)} />
            <div className="w-80 bg-background border-l border-border flex flex-col overflow-y-auto">
              <div className="flex items-center justify-between px-3 py-2 border-b border-border">
                <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                  <Zap className="size-3 text-amber-500" />
                  工具面板
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="size-6 p-0"
                  onClick={() => setLeftCollapsed(true)}
                >
                  <X className="size-3.5" />
                </Button>
              </div>
              <ScrollArea className="flex-1">
                <div className="p-3 space-y-4">
                  <section>
                    <div className="text-xs font-medium text-muted-foreground mb-2 flex items-center gap-1.5">
                      <FolderOpen className="size-3" />
                      素材提取
                      {getExtractStatusBadge()}
                    </div>
                    <div className="space-y-1.5">
                      <Button
                        size="sm"
                        className="w-full h-7 text-xs gap-1.5"
                        onClick={() => { handleExtractAll(); setLeftCollapsed(true) }}
                        disabled={extracting}
                      >
                        {extracting ? <Loader2 className="size-3 animate-spin" /> : <Download className="size-3" />}
                        提取全部素材
                      </Button>
                    </div>
                  </section>
                  <Separator />
                  <section>
                    <div className="text-xs font-medium text-muted-foreground mb-2 flex items-center gap-1.5">
                      <Filter className="size-3" />
                      类型筛选
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(['all', 'character', 'scene', 'prop'] as TypeFilter[]).map((type) => {
                        const count = type === 'all' ? counts.all : counts[type]
                        const isActive = typeFilter === type
                        const label = type === 'all' ? '全部' : TYPE_LABELS[type]
                        return (
                          <button
                            key={type}
                            className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors border ${
                              isActive ? 'bg-amber-500/15 text-amber-600 border-amber-500/30' : 'bg-muted/50 text-muted-foreground border-transparent hover:bg-muted'
                            }`}
                            onClick={() => { setTypeFilter(type); setLeftCollapsed(true) }}
                          >
                            {label} ({count})
                          </button>
                        )
                      })}
                    </div>
                  </section>
                </div>
              </ScrollArea>
            </div>
          </div>
        )}

    </>
  )
}
