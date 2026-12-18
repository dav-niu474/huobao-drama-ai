'use client'

import { motion } from 'framer-motion'
import { Users, Loader2, Download, Sparkles, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AgentExecutionPanel, type AgentLogEntry } from '@/components/agent-execution-panel'
import { useExtractPanelActions } from './extract-panel/use-extract-panel-actions'
import { ExtractPanelContent } from './extract-panel/content'
import type { ExtractPanelProps } from './types'

// ── Main ExtractPanel component ──────────────────────────────

export function ExtractPanel({
  characters,
  scenes,
  props,
  aiLoading,
  isExtracting,
  episode,
  agentExec,
  copiedField,
  handleExtract,
  handleCopy,
  onUpdateCharacter,
  onUpdateScene,
  onUpdateProp,
  // PR-F: Global asset import props
  globalAssetsImported,
  importingAssets,
  onReimportGlobalAssets,
  // Refresh parent data after AI asset extraction
  onRefresh,
}: ExtractPanelProps) {
  const actions = useExtractPanelActions({ episode, onRefresh, onUpdateCharacter, onUpdateScene })

  // ── Empty state ──────────────────────────────────────────
  if (characters.length === 0 && scenes.length === 0 && props.length === 0 && !isExtracting && !aiLoading) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center max-w-md"
        >
          <div className="mx-auto size-16 rounded-full bg-primary/10 flex items-center justify-center mb-5">
            <Users className="size-8 text-primary" />
          </div>
          <h2 className="text-lg font-semibold mb-2">提取角色与场景</h2>
          <p className="text-sm text-muted-foreground mb-6">
            AI将从剧本中提取角色信息和场景描述，用于后续分镜制作
          </p>
          {/* PR-F: Import global assets button if available */}
          {globalAssetsImported === false && onReimportGlobalAssets && (
            <div className="mb-4">
              <Button
                variant="outline"
                onClick={onReimportGlobalAssets}
                disabled={importingAssets}
                className="text-primary border-primary/30 hover:bg-primary/5"
              >
                {importingAssets ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
                导入全局素材
              </Button>
              <p className="text-xs text-muted-foreground mt-2">从素材工作台导入已有的角色和场景</p>
            </div>
          )}
          <Button
            onClick={handleExtract}
            disabled={aiLoading}
            className="amber-glow"
          >
            <Sparkles className="size-4" />
            开始提取
          </Button>
        </motion.div>
      </div>
    )
  }

  // ── Loading / failed state — Agent Execution Panel ──────
  // Keep the panel mounted after a failure so the error timeline stays
  // visible with an in-place retry (previously it unmounted instantly
  // and the error only survived as a transient toast).
  const extractorError = agentExec.errors['extractor'] ?? null
  const extractorRunning = agentExec.isRunning('extractor')
  if (isExtracting || aiLoading || extractorRunning || extractorError || (agentExec.logs['extractor']?.length ?? 0) > 0) {
    const extractorFailed = !!extractorError && !extractorRunning && !aiLoading
    return (
      <div className="min-w-0 flex-1 overflow-y-auto p-4">
        <AgentExecutionPanel
          agentType="extractor"
          agentName="角色场景提取器"
          isRunning={extractorRunning}
          logs={(agentExec.logs['extractor'] as AgentLogEntry[]) || []}
          resultText={agentExec.resultTexts['extractor']}
          structuredAssets={{ characters, scenes, props }}
          defaultExpanded
          duration={agentExec.durations['extractor']}
          error={extractorError}
          lastExecutedAt={agentExec.lastExecutedAt['extractor']}
        />
        {extractorFailed && (
          <div className="mt-4 flex items-center justify-center gap-3">
            <Button onClick={handleExtract} disabled={aiLoading} variant="outline" className="min-h-9">
              <RefreshCw className="size-4" />
              重新提取
            </Button>
            <Button
              variant="ghost"
              onClick={() => agentExec.clearAgent('extractor')}
              className="min-h-9 text-muted-foreground"
            >
              清空并返回
            </Button>
          </div>
        )}
      </div>
    )
  }

  return <ExtractPanelContent {...{ characters, scenes, props, aiLoading, isExtracting, episode, agentExec, copiedField, handleExtract, handleCopy, onUpdateCharacter, onUpdateScene, onUpdateProp, globalAssetsImported, importingAssets, onReimportGlobalAssets, ...actions }} />
}
