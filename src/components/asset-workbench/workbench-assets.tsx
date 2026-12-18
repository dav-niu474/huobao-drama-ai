import type { AssetWorkbenchModel } from './use-asset-workbench'
import { TYPE_LABELS, type SortKey } from './types'
import { AssetCard, AssetListItem } from './asset-items'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Progress } from '@/components/ui/progress'
import { Textarea } from '@/components/ui/textarea'
import { Separator } from '@/components/ui/separator'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Loader2, Download, RotateCcw, Palette, Check, Sparkles, ImageIcon, Play, Filter, FolderOpen, Zap, X, Search, LayoutGrid, List, Plus, Users, RefreshCw, ChevronLeft, ChevronRight } from 'lucide-react'

export function WorkbenchAssets({ workbench }: { workbench: AssetWorkbenchModel }) {
  const { navigateToProject, navigateToScriptWorkbench, selectedDramaId, currentDrama, leftCollapsed, setLeftCollapsed, typeFilter, setTypeFilter, searchQuery, setSearchQuery, viewMode, setViewMode, sortKey, setSortKey, extracting, assetStatus, artStyles, selectedStyle, setSelectedStyle, applyingStyle, polishing, batchProgress, imageSize, setImageSize, detailAsset, setDetailAsset, editPrompt, setEditPrompt, isEditing, setIsEditing, showAddDialog, setShowAddDialog, addType, setAddType, addName, setAddName, addDescription, setAddDescription, showHireDialog, setShowHireDialog, readyActors, selectedActorId, setSelectedActorId, hireRoleName, setHireRoleName, hireRole, setHireRole, loadingActors, hiringActor, counts, filteredAssets, loadDrama, loadExtractStatus, handleExtractAll, handleReExtract, handleApplyStyle, handlePolishAll, handleBatchGenerate, handleGenerateSingle, handleDeleteAsset, handleAddManual, handleOpenDetail, handleSavePrompt, openHireDialog, hireActor } = workbench
  return (
    <>
        {/* ── 右素材面板 ── */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Header bar */}
          <div className="border-b border-border px-4 py-2 flex items-center gap-3 shrink-0">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
              <Input
                placeholder="搜索素材名称/描述..."
                className="h-7 text-xs pl-7"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant={viewMode === 'grid' ? 'secondary' : 'ghost'}
                size="sm"
                className="size-7 p-0"
                onClick={() => setViewMode('grid')}
              >
                <LayoutGrid className="size-3.5" />
              </Button>
              <Button
                variant={viewMode === 'list' ? 'secondary' : 'ghost'}
                size="sm"
                className="size-7 p-0"
                onClick={() => setViewMode('list')}
              >
                <List className="size-3.5" />
              </Button>
            </div>
            <Select value={sortKey} onValueChange={(v) => setSortKey(v as SortKey)}>
              <SelectTrigger className="h-7 text-xs w-24">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="name">按名称</SelectItem>
                <SelectItem value="type">按类型</SelectItem>
                <SelectItem value="createdAt">按时间</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs gap-1"
              onClick={() => setShowAddDialog(true)}
            >
              <Plus className="size-3" />
              手动添加
            </Button>
            <Button variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={openHireDialog}>
              <Users className="size-3" />雇佣演员
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="size-7 p-0"
              onClick={() => { loadDrama(); loadExtractStatus() }}
            >
              <RefreshCw className="size-3.5" />
            </Button>
          </div>

          {/* Asset Grid / List */}
          <ScrollArea className="flex-1">
            {filteredAssets.length > 0 ? (
              viewMode === 'grid' ? (
                <div className="p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                  {filteredAssets.map((asset) => (
                    <AssetCard
                      key={`${asset.type}-${asset.id}`}
                      asset={asset}
                      onOpen={handleOpenDetail}
                      onGenerate={handleGenerateSingle}
                      onDelete={handleDeleteAsset}
                    />
                  ))}
                </div>
              ) : (
                <div className="p-4 space-y-2">
                  {filteredAssets.map((asset) => (
                    <AssetListItem
                      key={`${asset.type}-${asset.id}`}
                      asset={asset}
                      onOpen={handleOpenDetail}
                      onGenerate={handleGenerateSingle}
                      onDelete={handleDeleteAsset}
                    />
                  ))}
                </div>
              )
            ) : (
              <div className="flex-1 flex items-center justify-center h-64">
                <div className="text-center space-y-3">
                  <Palette className="size-12 mx-auto text-amber-500/30" />
                  <div>
                    <h3 className="text-sm font-medium">暂无素材</h3>
                    <p className="text-xs text-muted-foreground mt-1">
                      从剧本提取素材或手动添加
                    </p>
                  </div>
                  <div className="flex gap-2 justify-center">
                    <Button
                      size="sm"
                      className="text-xs gap-1"
                      onClick={handleExtractAll}
                      disabled={extracting}
                    >
                      <Download className="size-3" />
                      提取素材
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-xs gap-1"
                      onClick={() => setShowAddDialog(true)}
                    >
                      <Plus className="size-3" />
                      手动添加
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </ScrollArea>
        </div>

    </>
  )
}
