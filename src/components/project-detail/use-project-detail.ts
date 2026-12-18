'use client'

import { useEffect, useState, useCallback } from 'react'
import { useTranslations } from 'next-intl'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAppStore, type DramaDetail, type LockedConfig } from '@/lib/store'
import { api } from '@/lib/api'
import { normalizeModelSelection } from '@/lib/provider-models'
import { useToast } from '@/hooks/use-toast'
import { buildStyleLabels, formatDuration } from './helpers'
import { type DramaMergeStatus } from './drama-final-cut-card'
import { projectDetailQueryOptions } from './query'

export function useProjectDetail() {
  const {
    selectedDramaId,
    currentDrama,
    setCurrentDrama,
    navigateToProjects,
    navigateToEpisode,
    navigateToScriptWorkbench,
    setLoading,
    loading,
  } = useAppStore()
  const { toast } = useToast()
  const tc = useTranslations('common')
  const tp = useTranslations('projectDetail')
  const tn = useTranslations('nav')
  const tpr = useTranslations('project')
  const queryClient = useQueryClient()

  // Build style labels once
  const STYLE_LABELS = buildStyleLabels(tpr)

  // Add episode dialog
  const [addEpOpen, setAddEpOpen] = useState(false)
  const [splitOpen, setSplitOpen] = useState(false)
  const [newEpTitle, setNewEpTitle] = useState('')
  const [adding, setAdding] = useState(false)

  // Inline title editing
  const [isEditingTitle, setIsEditingTitle] = useState(false)
  const [editTitle, setEditTitle] = useState('')
  const [savingTitle, setSavingTitle] = useState(false)

  // Bulk lock/unlock state
  const [bulkLoading, setBulkLoading] = useState(false)

  // Default lock config dialog
  const [lockSettingsOpen, setLockSettingsOpen] = useState(false)
  const [defaultLockConfig, setDefaultLockConfig] = useState<LockedConfig>({})
  const [savingLockConfig, setSavingLockConfig] = useState(false)

  // Cost stats dialog
  const [costStatsOpen, setCostStatsOpen] = useState(false)

  // Batch pipeline state
  const [batchStatus, setBatchStatus] = useState<{
    batchId: string
    status: 'running' | 'completed' | 'paused' | 'failed'
    totalEpisodes: number
    completedEpisodes: number
    currentEpisode: number
    currentStep: string
    progressPercent: number
    episodes: Array<{
      episodeId: string
      episodeNumber: number
      title: string
      status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped'
      completedSteps: number
      totalSteps: number
      currentStep: string | null
      error?: string
      /** 软失败步骤的错误明细（供前端展示与重试失败集） */
      stepErrors?: string[]
    }>
  } | null>(null)
  const [batchLoading, setBatchLoading] = useState(false)
  const [batchExpanded, setBatchExpanded] = useState(false)
  const [batchPolling, setBatchPolling] = useState(false)

  // ── Drama final cut (整剧成片) ──
  const [mergeStatus, setMergeStatus] = useState<DramaMergeStatus | null>(null)
  const [merging, setMerging] = useState(false)

  // Collaboration sidebar
  const [collabOpen, setCollabOpen] = useState(false)

  // Dashboard view
  const [showDashboard, setShowDashboard] = useState(false)

  // Generation History & Publish tabs
  const [detailTab, setDetailTab] = useState<'episodes' | 'history' | 'publish-records'>('episodes')
  const [publishOpen, setPublishOpen] = useState(false)

  // Import from library dialog
  const [importOpen, setImportOpen] = useState(false)
  const [importAssets, setImportAssets] = useState<any[]>([])
  const [importLoading, setImportLoading] = useState(false)
  const [importCategory, setImportCategory] = useState<string>('all')
  const [importSearch, setImportSearch] = useState('')
  const [applyingAssetId, setApplyingAssetId] = useState<string | null>(null)

  // Details are cached and deduplicated with list-card prefetches. Navigation
  // can render immediately while this query fills the skeleton.
  const detailQuery = useQuery({
    ...projectDetailQueryOptions(selectedDramaId ?? ''),
    enabled: !!selectedDramaId,
    initialData: currentDrama?.id === selectedDramaId ? currentDrama : undefined,
  })

  useEffect(() => {
    if (detailQuery.data && detailQuery.data.id === selectedDramaId) {
      setCurrentDrama(detailQuery.data)
    }
  }, [detailQuery.data, selectedDramaId, setCurrentDrama])

  useEffect(() => {
    if (detailQuery.error) {
      toast({ title: tp('loadDetailFailed'), description: String(detailQuery.error), variant: 'destructive' })
    }
  }, [detailQuery.error, toast, tp])

  const fetchDrama = useCallback(async () => {
    if (!selectedDramaId) return
    try {
      // Mutation handlers call this function and need a fresh server value;
      // normal navigation still uses the 30 second shared cache.
      const detail = await queryClient.fetchQuery({
        ...projectDetailQueryOptions(selectedDramaId),
        staleTime: 0,
      })
      setCurrentDrama(detail)
    } catch (err) {
      toast({ title: tp('loadDetailFailed'), description: String(err), variant: 'destructive' })
    }
  }, [selectedDramaId, queryClient, setCurrentDrama, toast, tp])

  // ── Drama final cut (整剧成片) handlers ──────────────
  const fetchMergeStatus = useCallback(async () => {
    if (!selectedDramaId) return
    try {
      const status = await api.dramas.getDramaMergeStatus(selectedDramaId)
      setMergeStatus(status)
    } catch {
      // Non-critical — the card simply stays hidden / stale
    }
  }, [selectedDramaId])

  useEffect(() => {
    if (!selectedDramaId) return
    setMergeStatus(null)
    setBatchStatus(null)
    let cancelled = false
    // These are independent read-only endpoints; start them together so a
    // slow merge-status response cannot delay batch-status rendering.
    void Promise.allSettled([
      api.dramas.getDramaMergeStatus(selectedDramaId),
      api.dramas.getBatchStatus(selectedDramaId),
    ]).then(([mergeResult, batchResult]) => {
      if (cancelled) return
      if (mergeResult.status === 'fulfilled') setMergeStatus(mergeResult.value)
      if (batchResult.status === 'fulfilled') setBatchStatus(batchResult.value)
    })
    return () => { cancelled = true }
  }, [selectedDramaId])

  // Refresh merge readiness when a batch pipeline run finishes
  const batchFinished = batchStatus?.status === 'completed'
  useEffect(() => {
    if (batchFinished) fetchMergeStatus()
  }, [batchFinished, fetchMergeStatus])

  const handleMergeDrama = async () => {
    if (!selectedDramaId) return
    setMerging(true)
    try {
      const res = await api.dramas.mergeDrama(selectedDramaId)
      const failedNote =
        res.merge.failedEpisodes.length > 0
          ? `（下载失败：${res.merge.failedEpisodes.join('、')}）`
          : ''
      toast({
        title: '整剧合并完成',
        description: `已合并 ${res.merge.episodesMerged}/${res.merge.totalEpisodes} 集，总时长 ${formatDuration(res.merge.duration)}${failedNote}`,
      })
      setMergeStatus((prev) =>
        prev
          ? {
              ...prev,
              finalVideoUrl: res.merge.url,
              finalVideoDuration: res.merge.duration,
              dramaMergedAt: new Date().toISOString(),
            }
          : prev
      )
      fetchDrama()
    } catch (err) {
      toast({ title: '整剧合并失败', description: String(err), variant: 'destructive' })
    } finally {
      setMerging(false)
    }
  }

  // Add episode
  const handleAddEpisode = async () => {
    if (!selectedDramaId) return
    setAdding(true)
    try {
      await api.episodes.create(selectedDramaId, {
        title: newEpTitle.trim() || undefined,
      })
      toast({ title: tp('episodeAdded') })
      setAddEpOpen(false)
      setNewEpTitle('')
      fetchDrama()
    } catch (err) {
      toast({ title: tp('addFailed'), description: String(err), variant: 'destructive' })
    } finally {
      setAdding(false)
    }
  }

  const drama = (currentDrama?.id === selectedDramaId ? currentDrama : null) as DramaDetail | null
  const detailLoading = detailQuery.isPending || (detailQuery.isFetching && !detailQuery.data)

  // Title editing handlers
  const handleStartEditTitle = () => {
    if (!drama) return
    setEditTitle(drama.title)
    setIsEditingTitle(true)
  }

  const handleSaveTitle = async () => {
    if (!drama || !editTitle.trim()) return
    if (editTitle.trim() === drama.title) {
      setIsEditingTitle(false)
      return
    }
    setSavingTitle(true)
    try {
      await api.dramas.update(drama.id, { title: editTitle.trim() })
      await fetchDrama()
      toast({ title: tp('titleUpdated') })
    } catch (err) {
      toast({ title: tp('updateFailed'), description: String(err), variant: 'destructive' })
      setEditTitle(drama.title)
    } finally {
      setSavingTitle(false)
      setIsEditingTitle(false)
    }
  }

  const handleCancelEditTitle = () => {
    setIsEditingTitle(false)
    setEditTitle('')
  }

  // ── Bulk lock/unlock handlers ──
  const handleBulkLock = async () => {
    if (!selectedDramaId) return
    setBulkLoading(true)
    try {
      const res = await fetch(`/api/dramas/${selectedDramaId}/bulk-lock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'lock' }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || tp('operationFailed'))
      toast({ title: data.message || tp('allEpisodesLocked') })
      fetchDrama()
    } catch (err) {
      toast({ title: tp('bulkLockFailed'), description: String(err), variant: 'destructive' })
    } finally {
      setBulkLoading(false)
    }
  }

  const handleBulkUnlock = async () => {
    if (!selectedDramaId) return
    setBulkLoading(true)
    try {
      const res = await fetch(`/api/dramas/${selectedDramaId}/bulk-lock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'unlock' }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || tp('operationFailed'))
      toast({ title: data.message || tp('allEpisodesUnlocked') })
      fetchDrama()
    } catch (err) {
      toast({ title: tp('bulkUnlockFailed'), description: String(err), variant: 'destructive' })
    } finally {
      setBulkLoading(false)
    }
  }

  // ── Default lock config handlers ──
  const handleOpenLockSettings = () => {
    if (!drama) return
    const raw = drama.defaultLockedConfig
    if (raw && raw !== 'null') {
      try {
        setDefaultLockConfig(JSON.parse(raw))
      } catch {
        setDefaultLockConfig({})
      }
    } else {
      setDefaultLockConfig({})
    }
    setLockSettingsOpen(true)
  }

  // ── Batch Pipeline handlers ───────────────────────────────
  const fetchBatchStatus = useCallback(async () => {
    if (!selectedDramaId) return
    try {
      const status = await api.dramas.getBatchStatus(selectedDramaId)
      setBatchStatus(status)
    } catch {
      // No batch found — that's fine
      setBatchStatus(null)
    }
  }, [selectedDramaId])

  // Poll batch status when running
  useEffect(() => {
    if (!batchPolling || batchStatus?.status !== 'running') {
      setBatchPolling(false)
      return
    }
    const interval = setInterval(() => {
      fetchBatchStatus()
    }, 3000)
    return () => clearInterval(interval)
  }, [batchPolling, batchStatus?.status, fetchBatchStatus])

  // Auto-stop polling when batch completes
  useEffect(() => {
    if (batchStatus?.status && batchStatus.status !== 'running') {
      setBatchPolling(false)
    }
  }, [batchStatus?.status])

  const handleStartBatch = async () => {
    if (!selectedDramaId) return
    setBatchLoading(true)
    try {
      await api.dramas.startBatchPipeline(selectedDramaId)
      toast({ title: tp('batchStarted') })
      setBatchPolling(true)
      fetchBatchStatus()
    } catch (err) {
      toast({ title: tp('startFailed'), description: String(err), variant: 'destructive' })
    } finally {
      setBatchLoading(false)
    }
  }

  const handlePauseBatch = async () => {
    if (!selectedDramaId) return
    setBatchLoading(true)
    try {
      await api.dramas.pauseBatchPipeline(selectedDramaId)
      toast({ title: tp('batchPaused') })
      fetchBatchStatus()
    } catch (err) {
      toast({ title: tp('pauseFailed'), description: String(err), variant: 'destructive' })
    } finally {
      setBatchLoading(false)
    }
  }

  const handleResumeBatch = async () => {
    if (!selectedDramaId) return
    setBatchLoading(true)
    try {
      await api.dramas.resumeBatchPipeline(selectedDramaId)
      toast({ title: tp('batchResumed') })
      setBatchPolling(true)
      fetchBatchStatus()
    } catch (err) {
      toast({ title: tp('resumeFailed'), description: String(err), variant: 'destructive' })
    } finally {
      setBatchLoading(false)
    }
  }

  // 重试失败集（含步骤软失败的集）：各步骤自身有幂等 guard，
  // 已完成的产物不会重复生成，只补齐缺失部分
  const handleRetryFailedEpisodes = async () => {
    if (!selectedDramaId || !batchStatus) return
    const retryIds = batchStatus.episodes
      .filter((e) => e.status === 'failed' || (e.stepErrors && e.stepErrors.length > 0))
      .map((e) => e.episodeId)
    if (retryIds.length === 0) return
    setBatchLoading(true)
    try {
      await api.dramas.startBatchPipeline(selectedDramaId, retryIds)
      toast({ title: tp('retryFailedStarted'), description: `${retryIds.length} 集` })
      setBatchPolling(true)
      fetchBatchStatus()
    } catch (err) {
      toast({ title: tp('startFailed'), description: String(err), variant: 'destructive' })
    } finally {
      setBatchLoading(false)
    }
  }

  const handleSaveDefaultLockConfig = async () => {
    if (!drama) return
    setSavingLockConfig(true)
    try {
      const clean: LockedConfig = {}
      const [globalData, userData] = await Promise.all([api.settings.get(), api.userProvider.get()])
      const records = [...Object.values(globalData.providers).flat(), ...Object.values(userData.providers).flat()]
      for (const [k, v] of Object.entries(defaultLockConfig)) {
        if (v) {
          const normalized = normalizeModelSelection(v, records, k as 'llm' | 'image' | 'video' | 'tts')
          if (!normalized?.includes('::')) throw new Error(`无法确认${k}模型「${v}」所属供应商，请前往设置 → Models 重新选择。`)
          Object.assign(clean, { [k]: normalized })
        }
      }
      await api.dramas.update(drama.id, {
        defaultLockedConfig: Object.keys(clean).length > 0 ? JSON.stringify(clean) : 'null',
      } as any)
      toast({ title: tp('defaultAiConfigSaved') })
      setLockSettingsOpen(false)
      fetchDrama()
    } catch (err) {
      toast({ title: tp('saveFailed'), description: String(err), variant: 'destructive' })
    } finally {
      setSavingLockConfig(false)
    }
  }

    return {
    selectedDramaId,
    currentDrama,
    setCurrentDrama,
    navigateToProjects,
    navigateToEpisode,
    navigateToScriptWorkbench,
    setLoading,
    loading: detailLoading || loading,
    toast,
    tc,
    tp,
    tn,
    tpr,
    STYLE_LABELS,
    addEpOpen,
    setAddEpOpen,
    splitOpen,
    setSplitOpen,
    newEpTitle,
    setNewEpTitle,
    adding,
    setAdding,
    isEditingTitle,
    setIsEditingTitle,
    editTitle,
    setEditTitle,
    savingTitle,
    setSavingTitle,
    bulkLoading,
    setBulkLoading,
    lockSettingsOpen,
    setLockSettingsOpen,
    defaultLockConfig,
    setDefaultLockConfig,
    savingLockConfig,
    setSavingLockConfig,
    costStatsOpen,
    setCostStatsOpen,
    batchStatus,
    setBatchStatus,
    batchLoading,
    setBatchLoading,
    batchExpanded,
    setBatchExpanded,
    batchPolling,
    setBatchPolling,
    mergeStatus,
    setMergeStatus,
    merging,
    setMerging,
    collabOpen,
    setCollabOpen,
    showDashboard,
    setShowDashboard,
    detailTab,
    setDetailTab,
    publishOpen,
    setPublishOpen,
    importOpen,
    setImportOpen,
    importAssets,
    setImportAssets,
    importLoading,
    setImportLoading,
    importCategory,
    setImportCategory,
    importSearch,
    setImportSearch,
    applyingAssetId,
    setApplyingAssetId,
    fetchDrama,
    fetchMergeStatus,
    batchFinished,
    handleMergeDrama,
    handleAddEpisode,
    drama,
    handleStartEditTitle,
    handleSaveTitle,
    handleCancelEditTitle,
    handleBulkLock,
    handleBulkUnlock,
    handleOpenLockSettings,
    fetchBatchStatus,
    handleStartBatch,
    handlePauseBatch,
    handleResumeBatch,
    handleRetryFailedEpisodes,
    handleSaveDefaultLockConfig
  }
}

export type ProjectDetailState = ReturnType<typeof useProjectDetail>
