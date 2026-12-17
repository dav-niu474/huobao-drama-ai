'use client'

import { ChevronRight, ChevronLeft, Loader2, Palette } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useAssetWorkbench } from './asset-workbench/use-asset-workbench'
import { WorkbenchTools } from './asset-workbench/workbench-tools'
import { WorkbenchAssets } from './asset-workbench/workbench-assets'
import { WorkbenchDialogs } from './asset-workbench/workbench-dialogs'

export function AssetWorkbench() {
  const workbench = useAssetWorkbench()
  const { navigateToProject, navigateToScriptWorkbench, selectedDramaId, currentDrama, leftCollapsed, setLeftCollapsed, extracting, polishing, batchProgress } = workbench
  return (
    <div className="flex flex-col h-full bg-background">
      {/* 顶部导航 + 面包屑 */}
      <div className="h-12 border-b border-border flex items-center px-4 gap-3 shrink-0">
        {/* Breadcrumb: 项目名 > 剧本生成工作台 > 素材管理工作台 */}
        <button
          onClick={() => selectedDramaId && navigateToProject(selectedDramaId)}
          className="text-sm text-muted-foreground hover:text-foreground transition-colors truncate max-w-28"
        >
          {currentDrama?.title || '项目'}
        </button>
        <ChevronRight className="size-3.5 text-muted-foreground/50 shrink-0" />
        <button
          onClick={() => selectedDramaId && navigateToScriptWorkbench(selectedDramaId)}
          className="text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          剧本生成
        </button>
        <ChevronRight className="size-3.5 text-muted-foreground/50 shrink-0" />
        <div className="flex items-center gap-1.5">
          <Palette className="size-4 text-amber-500" />
          <span className="text-sm font-medium">素材管理工作台</span>
        </div>
        {(extracting || polishing || batchProgress.active) && (
          <Badge variant="outline" className="text-[10px] px-2 py-0 text-amber-600 border-amber-300">
            <Loader2 className="size-3 mr-1 animate-spin" />
            处理中...
          </Badge>
        )}
        {!extracting && !polishing && !batchProgress.active && (
          <div className="ml-auto" />
        )}
        <Button
          variant="outline"
          size="sm"
          className="hidden sm:inline-flex text-xs gap-1"
          onClick={() => selectedDramaId && navigateToProject(selectedDramaId)}
        >
          进入管线 →
        </Button>
        {/* Mobile drawer toggle */}
        <Button
          variant="ghost"
          size="sm"
          className="size-8 p-0 lg:hidden"
          onClick={() => setLeftCollapsed(!leftCollapsed)}
        >
          {leftCollapsed ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}
        </Button>
      </div>

      <div className="flex flex-1 overflow-hidden">
        <WorkbenchTools workbench={workbench} />
        <WorkbenchAssets workbench={workbench} />
      </div>
      <WorkbenchDialogs workbench={workbench} />
    </div>
  )
}
