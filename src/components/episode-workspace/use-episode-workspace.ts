'use client'

import { useEffect, useState, useCallback, useRef, useMemo } from 'react'
import { useAppStore, type EpisodeDetail, type Character, type Scene, type Prop, type Storyboard, type LockedConfig, type Episode } from '@/lib/store'
import { api } from '@/lib/api'
import { useToast } from '@/hooks/use-toast'
import { usePermissions } from '@/hooks/use-permissions'
import { useAgentExecution } from '@/components/agent-execution-panel'
import { EMPTY_RESULT_DIALOG, type ResultDialogState } from '@/components/episode/result-dialog'

// Sub-components
import type { NovelImportResult } from '@/components/episode/novel-import-card'
import type { MainTab, SettingsTab, FilmTab, FailedBatchItem, BatchKind, PendingNav } from '@/components/episode-workspace/types'

// Shared types & helpers
import type { UploadOptions, BatchProgress, PipelineStepKey, PipelineStepStatus, PipelineStatus, VoiceInfo, MergeStatus, GridConfig, GridGenerationState } from '@/components/episode/types'
import { PIPELINE_STEPS, statusBadge } from '@/components/episode/helpers'
import { runBatch } from '@/lib/batch-runner'

import type { WorkspaceContext } from './workspace-context'
import { useCoreStateHandlers } from './core-state'
import { useCoreNavigationHandlers } from './core-navigation'
import { createScriptAssetsHandlers } from './script-assets'
import { createMediaHandlers } from './media'
import { createComposeHandlers } from './compose'

// ── Workspace state and handlers ─────────────────────────────

export function useEpisodeWorkspace() {
  const {
    selectedDramaId,
    selectedEpisodeId,
    currentEpisode,
    setCurrentEpisode,
    currentDrama,
    setCurrentDrama,
    navigateToProject,
    aiLoading,
    setAiLoading,
  } = useAppStore()
  const { toast } = useToast()
  const perms = usePermissions()

  // ★ 五大生产流程 Tab：剧本 / 设定 / 分镜 / 画布 / 短片（参考 seko 式工作台）
  const [mainTab, setMainTab] = useState<MainTab>('script')
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('extract')
  const [filmTab, setFilmTab] = useState<FilmTab>('dubbing')
  const [scriptGenerating, setScriptGenerating] = useState(false)
  const [dramaEpisodes, setDramaEpisodes] = useState<Episode[]>([])
  const [switchingEpisode, setSwitchingEpisode] = useState(false)
  const [episodeLoading, setEpisodeLoading] = useState(true)
  // 「从小说分集」弹窗（顶栏入口；剧本页空态另有内嵌导入卡片）
  const [splitOpen, setSplitOpen] = useState(false)
  const [rawContent, setRawContent] = useState('')
  const [scriptContent, setScriptContent] = useState('')
  const loadedContentRef = useRef({ raw: '', script: '' })
  const liveContentRef = useRef({ raw: '', script: '' })
  liveContentRef.current = { raw: rawContent, script: scriptContent }
  const loadedEpisodeIdRef = useRef<string | null>(null)
  const [pendingNav, setPendingNav] = useState<PendingNav | null>(null)
  const [epQuery, setEpQuery] = useState('')
  const [renumbering, setRenumbering] = useState(false)
  const [characters, setCharacters] = useState<Character[]>([])
  const [scenes, setScenes] = useState<Scene[]>([])
  const [props, setProps] = useState<Prop[]>([])
  const [storyboards, setStoryboards] = useState<Storyboard[]>([])
  const [saving, setSaving] = useState(false)
  const [generatingCharImg, setGeneratingCharImg] = useState<string | null>(null)
  const [generatingSceneImg, setGeneratingSceneImg] = useState<string | null>(null)
  const [generatingShotImg, setGeneratingShotImg] = useState<string | null>(null)
  const [generatingVideo, setGeneratingVideo] = useState<string | null>(null)
  const [generatingTts, setGeneratingTts] = useState<string | null>(null)
  const [copiedField, setCopiedField] = useState<string | null>(null)
  const [uploadingField, setUploadingField] = useState<string | null>(null)
  const [resultDialog, setResultDialog] = useState<ResultDialogState>(EMPTY_RESULT_DIALOG)
  const [agentOpen, setAgentOpen] = useState(false)

  // PR-F: Global asset import state
  const [importingAssets, setImportingAssets] = useState(false)

  // Helper to show result dialog for major AI flow completions
  const showResultDialog = (
    status: ResultDialogState['status'],
    title: string,
    description: string,
    details?: string[],
    secondary?: { label: string; onClick: () => void }
  ) => {
    setResultDialog({
      open: true,
      status,
      title,
      description,
      details,
      secondaryLabel: secondary?.label,
      onSecondary: secondary?.onClick,
    })
  }

  // ── 批量结果汇总：全部成功 toast；部分失败 → 警告弹窗 + 重试失败项 ──
  const showBatchResult = (
    kind: BatchKind,
    noun: string,
    failed: FailedBatchItem[],
    succeeded: number,
    total: number,
    aborted: boolean
  ) => {
    if (aborted) {
      toast({ title: `已取消${noun}生成`, description: `本次已完成 ${succeeded}/${total} 个，可随时重新开始` })
      return
    }
    if (failed.length === 0) {
      toast({ title: `${total}个${noun}全部生成完毕` })
      return
    }
    setLastBatchFailed({ kind, items: failed })
    showResultDialog(
      'warning',
      `${succeeded}/${total} 个${noun}生成完毕，${failed.length} 个失败`,
      '失败原因已列出。可能是限流或网络抖动，可一键重试失败项。',
      failed.slice(0, 8).map((f) => `${f.label}：${f.error.slice(0, 100)}`),
      { label: `重试失败项（${failed.length} 个）`, onClick: () => void handleRetryFailedBatch() }
    )
    if (failed.length > 8) {
      // 详情太多时只弹窗展示前 8 条，完整明细输出到控制台
      console.warn('[批量生成] 失败明细:', failed)
    }
  }

  // ── 一键重试最近一次批量的失败项 ──
  const handleRetryFailedBatch = async () => {
    if (!lastBatchFailed) return
    const ids = lastBatchFailed.items.map((f) => f.id)
    const kind = lastBatchFailed.kind
    setLastBatchFailed(null)
    setResultDialog(EMPTY_RESULT_DIALOG)
    if (kind === 'images') await handleGenerateAllImages(ids)
    else if (kind === 'videos') await handleGenerateAllVideos(ids)
    else if (kind === 'tts') await handleGenerateAllTts(ids)
    else if (kind === 'compose') await handleComposeAll(ids)
    else if (kind === 'charImages') await handleGenerateAllCharImages(ids)
    else if (kind === 'sceneImages') await handleGenerateAllSceneImages(ids)
  }

  // Pipeline status state
  const [pipelineStatus, setPipelineStatus] = useState<PipelineStatus | null>(null)

  // Voice management state
  const [voices, setVoices] = useState<VoiceInfo[]>([])
  const [activeTtsProvider, setActiveTtsProvider] = useState<string | null>(null)
  const [voiceSamples, setVoiceSamples] = useState<Record<string, string>>({})
  const [generatingSample, setGeneratingSample] = useState<string | null>(null)

  // Agent execution hook — manages SSE streaming with rich log rendering
  const agentExec = useAgentExecution(selectedEpisodeId ?? undefined)
  const [batchProgress, setBatchProgress] = useState<BatchProgress | null>(null)
  // 批量取消 + 最近一次批量失败记录（用于失败详情弹窗的一键重试）
  const batchAbortRef = useRef<AbortController | null>(null)
  const [lastBatchFailed, setLastBatchFailed] = useState<{ kind: BatchKind; items: FailedBatchItem[] } | null>(null)
  const [generatingAllTts, setGeneratingAllTts] = useState(false)
  const [composing, setComposing] = useState<string | null>(null)
  const [composingAll, setComposingAll] = useState(false)
  const [ffmpegAvailable, setFfmpegAvailable] = useState(false)
  const [merging, setMerging] = useState(false)
  const [mergeStatus, setMergeStatus] = useState<MergeStatus | null>(null)
  const [previewMode, setPreviewMode] = useState(false)
  const [currentPreviewShot, setCurrentPreviewShot] = useState(0)
  const [exporting, setExporting] = useState(false)
  const previewVideoRef = useRef<HTMLVideoElement>(null)
  const previewAudioRef = useRef<HTMLAudioElement>(null)

  // Grid generation state
  const [gridState, setGridState] = useState<GridGenerationState>({
    isGeneratingGrid: false,
    isSplittingGrid: false,
    gridConfig: { mode: 'first_frame', rows: 2, cols: 2 },
  })

  // Workspace model selection - persisted in global store + localStorage
  const { workspaceModels, setWorkspaceModel, initWorkspaceModels, episodeLockedConfig, setEpisodeLockedConfig } = useAppStore()

  // Initialize workspace models from active provider config (only fills empty fields)
  useEffect(() => {
    api.ai.getActiveModels().then((models) => {
      initWorkspaceModels({
        llm: models.llm?.model || '',
        image: models.image?.model || '',
        video: models.video?.model || '',
        tts: models.tts?.model || '',
      })
    }).catch(() => {})
  }, [initWorkspaceModels])

  // ── Parse & sync locked config from episode data ───────────
  const isConfigLocked = episodeLockedConfig !== null

  // When episode loads, parse lockedConfig and apply to workspace if locked
  useEffect(() => {
    if (!currentEpisode) return
    const raw = currentEpisode.lockedConfig
    if (raw && raw !== 'null') {
      try {
        const parsed: LockedConfig = JSON.parse(raw)
        if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) {
          setEpisodeLockedConfig(parsed)
          // Override workspace models with locked values
          for (const [k, v] of Object.entries(parsed)) {
            const key = k as keyof typeof workspaceModels
            if (v && key in workspaceModels) {
              setWorkspaceModel(key, v)
            }
          }
          return
        }
      } catch { /* ignore parse errors */ }
    }
    // No valid lock — clear
    setEpisodeLockedConfig(null)
  }, [currentEpisode?.id])

  // ── Fetch pipeline status ────────────────────────────────────

  const fetchPipelineStatus = useCallback(async () => {
    if (!selectedEpisodeId) return
    try {
      const raw = await api.episodes.pipelineStatus(selectedEpisodeId)
      // api.ts already maps camelCase→snake_case keys and status: done→completed, partial→active
      // raw.pipeline has snake_case keys with { status: 'pending'|'active'|'completed', completed, total }
      const normalized: PipelineStatus = {
        steps: raw.pipeline as Record<PipelineStepKey, PipelineStepStatus> ?? {} as Record<PipelineStepKey, PipelineStepStatus>,
        summary: {
          totalSteps: raw.totalSteps ?? 12,
          completedSteps: raw.completedSteps ?? 0,
          partialSteps: 0,
          pendingSteps: (raw.totalSteps ?? 12) - (raw.completedSteps ?? 0),
          overallProgress: raw.progressPercent ?? 0,
          currentStep: '',
        },
        ffmpegAvailable: false,
        // Alias for code that references pipelineStatus.pipeline
        pipeline: raw.pipeline as Record<PipelineStepKey, PipelineStepStatus> ?? {} as Record<PipelineStepKey, PipelineStepStatus>,
        completedSteps: raw.completedSteps ?? 0,
        totalSteps: raw.totalSteps ?? 12,
        progressPercent: raw.progressPercent ?? 0,
      }
      setPipelineStatus(normalized)
    } catch {
      // Silently fail — pipeline status is not critical
    }
  }, [selectedEpisodeId])

  useEffect(() => {
    fetchPipelineStatus()
  }, [fetchPipelineStatus])

  // Re-fetch pipeline status when data changes
  useEffect(() => {
    fetchPipelineStatus()
  }, [rawContent, scriptContent, characters, scenes, storyboards, fetchPipelineStatus])

  // ── Fetch merge status & FFmpeg availability ────────────────

  const fetchMergeStatus = useCallback(async () => {
    if (!selectedEpisodeId) return
    try {
      const res = await fetch(`/api/episodes/${selectedEpisodeId}/merge`)
      if (res.ok) {
        const data = await res.json()
        setFfmpegAvailable(data.ffmpegAvailable ?? false)
        setMergeStatus({
          canMerge: data.canMerge ?? false,
          canMergePartial: data.canMergePartial ?? false,
          totalShots: data.shots?.total ?? 0,
          composedShots: data.shots?.composed ?? 0,
          ffmpegAvailable: data.ffmpegAvailable ?? false,
          latestMerge: data.merge
            ? {
                status: data.merge.status,
                mergedUrl: data.merge.mergedUrl,
                duration: data.merge.duration,
              }
            : null,
        })
      }
    } catch {
      // Silently fail
    }
  }, [selectedEpisodeId])

  useEffect(() => {
    fetchMergeStatus()
  }, [fetchMergeStatus])

  // Re-fetch merge status when storyboards change
  useEffect(() => {
    fetchMergeStatus()
  }, [storyboards, fetchMergeStatus])

  // ── Fetch available voices ───────────────────────────────────

  useEffect(() => {
    api.ai.listVoices().then((result) => {
      setVoices(result.voices as VoiceInfo[])
      setActiveTtsProvider(result.activeProvider)
    }).catch(() => {})
  }, [])

  // ── AbortController for pollAsyncTask — cancelled on unmount ──
  const pollAbortRef = useRef<AbortController | null>(null)
  useEffect(() => {
    return () => {
      pollAbortRef.current?.abort()
    }
  }, [])

  const workspaceContext: import('./workspace-context').WorkspaceContext = {}
  Object.assign(workspaceContext, { selectedDramaId, selectedEpisodeId, currentEpisode, setCurrentEpisode, currentDrama, setCurrentDrama, navigateToProject, aiLoading, setAiLoading, toast, perms, mainTab, setMainTab, settingsTab, setSettingsTab, filmTab, setFilmTab, scriptGenerating, setScriptGenerating, dramaEpisodes, setDramaEpisodes, switchingEpisode, setSwitchingEpisode, episodeLoading, setEpisodeLoading, splitOpen, setSplitOpen, rawContent, setRawContent, scriptContent, setScriptContent, loadedContentRef, liveContentRef, loadedEpisodeIdRef, pendingNav, setPendingNav, epQuery, setEpQuery, renumbering, setRenumbering, characters, setCharacters, scenes, setScenes, props, setProps, storyboards, setStoryboards, saving, setSaving, generatingCharImg, setGeneratingCharImg, generatingSceneImg, setGeneratingSceneImg, generatingShotImg, setGeneratingShotImg, generatingVideo, setGeneratingVideo, generatingTts, setGeneratingTts, copiedField, setCopiedField, uploadingField, setUploadingField, resultDialog, setResultDialog, agentOpen, setAgentOpen, importingAssets, setImportingAssets, showResultDialog, showBatchResult, pipelineStatus, setPipelineStatus, voices, setVoices, activeTtsProvider, setActiveTtsProvider, voiceSamples, setVoiceSamples, generatingSample, setGeneratingSample, agentExec, batchProgress, setBatchProgress, batchAbortRef, lastBatchFailed, setLastBatchFailed, generatingAllTts, setGeneratingAllTts, composing, setComposing, composingAll, setComposingAll, ffmpegAvailable, setFfmpegAvailable, merging, setMerging, mergeStatus, setMergeStatus, previewMode, setPreviewMode, currentPreviewShot, setCurrentPreviewShot, exporting, setExporting, previewVideoRef, previewAudioRef, gridState, setGridState, workspaceModels, setWorkspaceModel, initWorkspaceModels, episodeLockedConfig, setEpisodeLockedConfig, isConfigLocked, pollAbortRef, fetchMergeStatus, episode: currentEpisode })
  const corestateHandlers = useCoreStateHandlers(workspaceContext)
  Object.assign(workspaceContext, corestateHandlers)
  const { handleLockConfig, handleUnlockConfig, fetchEpisode } = corestateHandlers
  const corenavigationHandlers = useCoreNavigationHandlers(workspaceContext)
  Object.assign(workspaceContext, corenavigationHandlers)
  const { getStepCompletionInfo, getPipelineStepStatus, pipelineCompletedCount, pipelineTotalCount, handleSaveRaw, handleSaveScript, handleGenerateScript, hasUnsavedChanges, performNav, requestNav, handleSaveAndContinue, handleDiscardAndContinue, handleRenumber, handleSwitchEpisode, handleNovelSplitDone } = corenavigationHandlers
  const scriptassetsHandlers = createScriptAssetsHandlers(workspaceContext)
  Object.assign(workspaceContext, scriptassetsHandlers)
  const { handleExtract, handleVoiceAssign, handleAssignVoice, handleGenerateVoiceSample, handleBatchGenerateSamples, handleGenerateStoryboard, handleEnhanceShotPrompt, handleUpdateStoryboard, pollAsyncTask, pollGridStatus, handleGenerateSceneImage, handleGenerateCharImage, handleGenerateCharSheet, handleGenerateShotImage, handleGenerateAllImages, handleGridGenerate } = scriptassetsHandlers
  const mediaHandlers = createMediaHandlers(workspaceContext)
  Object.assign(workspaceContext, mediaHandlers)
  const { handleGenerateVideo, handleGenerateTts, handleGenerateAllVideos, handleGenerateAllCharImages, handleGenerateAllSceneImages, handleCopy, handleImportGlobalAssets, handleImportFromScriptWorkbench, handleUpload, handleGenerateAllTts } = mediaHandlers
  const composeHandlers = createComposeHandlers(workspaceContext)
  Object.assign(workspaceContext, composeHandlers)
  const { handleServerCompose, handleComposeShot, handleComposeAll, handleServerMerge, handleStartPreview, handlePreviewEnded, handleExport } = composeHandlers

  // ── Render: main tab content ───────────────────────────────

  const episode = currentEpisode

  // ── Pipeline next-action hint (畅通管线引导) ────────────────

  const nextAction = useMemo(() => {
    if (!scriptContent.trim()) return { tab: 'script' as MainTab, label: '生成剧本' }
    if (characters.length === 0 && scenes.length === 0)
      return { tab: 'settings' as MainTab, label: '提取角色与场景' }
    if (storyboards.length === 0) return { tab: 'storyboard' as MainTab, label: '生成分镜' }
    if (!storyboards.some((s) => s.videoUrl))
      return { tab: 'film' as MainTab, label: '生成镜头视频' }
    return null
  }, [scriptContent, characters, scenes, storyboards])

  const tabDone = (key: MainTab): boolean => {
    switch (key) {
      case 'script':
        return scriptContent.trim().length > 0
      case 'settings':
        return characters.length > 0 || scenes.length > 0
      case 'storyboard':
        return storyboards.length > 0
      case 'studio':
        return storyboards.length > 0
      case 'film':
        return storyboards.some((s) => s.videoUrl)
    }
  }

  // ── Episode info for top bar ───────────────────────────────

  const dramaTitle = currentDrama?.title ?? '项目'
  const episodeTitle = episode?.title || (episode ? `第${episode.episodeNumber}集` : '集')
  const sortedEpisodes = [...dramaEpisodes].sort((a, b) => a.episodeNumber - b.episodeNumber)
  const filteredEpisodes = epQuery.trim() ? sortedEpisodes.filter(ep => (ep.title || '').toLowerCase().includes(epQuery.trim().toLowerCase()) || String(ep.episodeNumber).includes(epQuery.trim())) : sortedEpisodes
  const currentIndex = sortedEpisodes.findIndex(ep => ep.id === selectedEpisodeId)
  const prevEpisode = currentIndex > 0 ? sortedEpisodes[currentIndex - 1] : null
  const nextEpisode = currentIndex >= 0 && currentIndex < sortedEpisodes.length - 1 ? sortedEpisodes[currentIndex + 1] : null
  const hasNumberingGaps = sortedEpisodes.some((ep, i) => ep.episodeNumber !== i + 1)


  return {
    selectedDramaId, selectedEpisodeId, currentEpisode, currentDrama, mainTab, setMainTab, settingsTab,
    setSettingsTab, filmTab, setFilmTab, scriptGenerating, switchingEpisode, episodeLoading, splitOpen,
    setSplitOpen, rawContent, scriptContent, setScriptContent, pendingNav, setPendingNav, epQuery,
    setEpQuery, renumbering, characters, scenes, props, setProps, storyboards, saving, generatingCharImg,
    generatingSceneImg, generatingShotImg, generatingVideo, generatingTts, copiedField, uploadingField,
    resultDialog, setResultDialog, agentOpen, setAgentOpen, importingAssets, pipelineStatus, voiceSamples,
    generatingSample, agentExec, batchProgress, generatingAllTts, composing, composingAll, ffmpegAvailable,
    merging, previewMode, currentPreviewShot, exporting, previewVideoRef, previewAudioRef, gridState,
    workspaceModels, isConfigLocked, pipelineCompletedCount, pipelineTotalCount, handleLockConfig,
    handleUnlockConfig, fetchEpisode, handleSaveScript, handleGenerateScript, requestNav,
    handleSaveAndContinue, handleDiscardAndContinue, handleRenumber, handleSwitchEpisode,
    handleNovelSplitDone, handleExtract, handleVoiceAssign, handleAssignVoice, handleGenerateVoiceSample,
    handleGenerateStoryboard, handleEnhanceShotPrompt, handleUpdateStoryboard, handleGenerateSceneImage,
    handleGenerateCharImage, handleGenerateCharSheet, handleGenerateShotImage, handleGenerateAllImages,
    handleGridGenerate, handleGenerateVideo, handleGenerateTts, handleGenerateAllVideos,
    handleGenerateAllCharImages, handleGenerateAllSceneImages, handleCopy, handleImportGlobalAssets,
    handleUpload, handleGenerateAllTts, handleComposeShot, handleComposeAll, handleStartPreview,
    handlePreviewEnded, handleExport, handleServerMerge, nextAction, tabDone, dramaTitle, episodeTitle,
    sortedEpisodes, filteredEpisodes, prevEpisode, nextEpisode, hasNumberingGaps, toast, perms, aiLoading,
    setPreviewMode, setCurrentPreviewShot,
  }
}
