import { useEffect, useState, useCallback, useRef, useMemo } from 'react'
import { useAppStore, type EpisodeDetail, type Character, type Scene, type Prop, type Storyboard, type LockedConfig, type Episode } from '@/lib/store'
import { api } from '@/lib/api'
import { normalizeModelSelection } from '@/lib/provider-models'
import { useToast } from '@/hooks/use-toast'
import { usePermissions } from '@/hooks/use-permissions'
import { useAgentExecution } from '@/components/agent-execution-panel'
import { EMPTY_RESULT_DIALOG, type ResultDialogState } from '@/components/episode/result-dialog'
import type { NovelImportResult } from '@/components/episode/novel-import-card'
import type { MainTab, SettingsTab, FilmTab, FailedBatchItem, BatchKind, PendingNav } from '@/components/episode-workspace/types'
import type { UploadOptions, BatchProgress, PipelineStepKey, PipelineStepStatus, PipelineStatus, VoiceInfo, MergeStatus, GridConfig, GridGenerationState } from '@/components/episode/types'
import { PIPELINE_STEPS, statusBadge } from '@/components/episode/helpers'
import { runBatch } from '@/lib/batch-runner'
import type { WorkspaceContext } from './workspace-context'

export function useCoreStateHandlers(ctx: WorkspaceContext) {
  const { selectedDramaId, selectedEpisodeId, currentEpisode, setCurrentEpisode, currentDrama, setCurrentDrama, navigateToProject, aiLoading, setAiLoading, toast, perms, mainTab, setMainTab, settingsTab, setSettingsTab, filmTab, setFilmTab, scriptGenerating, setScriptGenerating, dramaEpisodes, setDramaEpisodes, switchingEpisode, setSwitchingEpisode, episodeLoading, setEpisodeLoading, splitOpen, setSplitOpen, rawContent, setRawContent, scriptContent, setScriptContent, loadedContentRef, liveContentRef, loadedEpisodeIdRef, pendingNav, setPendingNav, epQuery, setEpQuery, renumbering, setRenumbering, characters, setCharacters, scenes, setScenes, props, setProps, storyboards, setStoryboards, saving, setSaving, generatingCharImg, setGeneratingCharImg, generatingSceneImg, setGeneratingSceneImg, generatingShotImg, setGeneratingShotImg, generatingVideo, setGeneratingVideo, generatingTts, setGeneratingTts, copiedField, setCopiedField, uploadingField, setUploadingField, resultDialog, setResultDialog, agentOpen, setAgentOpen, importingAssets, setImportingAssets, showResultDialog, showBatchResult, pipelineStatus, setPipelineStatus, voices, setVoices, activeTtsProvider, setActiveTtsProvider, voiceSamples, setVoiceSamples, generatingSample, setGeneratingSample, agentExec, batchProgress, setBatchProgress, batchAbortRef, lastBatchFailed, setLastBatchFailed, generatingAllTts, setGeneratingAllTts, composing, setComposing, composingAll, setComposingAll, ffmpegAvailable, setFfmpegAvailable, merging, setMerging, mergeStatus, setMergeStatus, previewMode, setPreviewMode, currentPreviewShot, setCurrentPreviewShot, exporting, setExporting, previewVideoRef, previewAudioRef, gridState, setGridState, workspaceModels, setWorkspaceModel, initWorkspaceModels, episodeLockedConfig, setEpisodeLockedConfig, isConfigLocked, pollAbortRef , fetchMergeStatus, episode, pollAsyncTask, getStepCompletionInfo, getPipelineStepStatus, pipelineCompletedCount, pipelineTotalCount, handleSaveRaw, handleSaveScript, handleGenerateScript, hasUnsavedChanges, performNav, requestNav, handleSaveAndContinue, handleDiscardAndContinue, handleRenumber, handleSwitchEpisode, handleNovelSplitDone, handleExtract, handleVoiceAssign, handleAssignVoice, handleGenerateVoiceSample, handleBatchGenerateSamples, handleGenerateStoryboard, handleEnhanceShotPrompt, handleUpdateStoryboard, handleGenerateSceneImage, handleGenerateCharImage, handleGenerateCharSheet, handleGenerateShotImage, handleGenerateAllImages, handleGridGenerate, handleGenerateVideo, handleGenerateTts, handleGenerateAllVideos, handleGenerateAllCharImages, handleGenerateAllSceneImages, handleCopy, handleImportGlobalAssets, handleImportFromScriptWorkbench, handleUpload, handleGenerateAllTts, handleServerCompose, handleComposeShot, handleComposeAll, handleServerMerge, handleStartPreview, handlePreviewEnded, handleExport } = ctx
    // ── Lock / Unlock handlers ──────────────────────────────────
    const handleLockConfig = async () => {
      if (!selectedEpisodeId) return
      try {
      const [globalData, userData] = await Promise.all([api.settings.get(), api.userProvider.get()])
      const records = [...Object.values(globalData.providers).flat(), ...Object.values(userData.providers).flat()]
      const config: LockedConfig = {
        llm: normalizeModelSelection(workspaceModels.llm, records, 'llm'),
        image: normalizeModelSelection(workspaceModels.image, records, 'image'),
        video: normalizeModelSelection(workspaceModels.video, records, 'video'),
        tts: normalizeModelSelection(workspaceModels.tts, records, 'tts'),
      }
      // Remove undefined keys
      const clean: LockedConfig = {}
      for (const [k, v] of Object.entries(config)) {
        if (v) {
          if (!v.includes('::')) throw new Error(`无法确认${k}模型「${v}」所属供应商，请前往设置 → Models 重新选择。`)
          Object.assign(clean, { [k]: v })
        }
      }
        await api.episodes.update(selectedEpisodeId, { lockedConfig: JSON.stringify(clean) } as any)
        setEpisodeLockedConfig(clean)
        toast({ title: 'AI配置已锁定', description: '本集所有AI操作将使用锁定的模型' })
      } catch (err) {
        toast({ title: '锁定失败', description: String(err), variant: 'destructive' })
      }
    }
  
    const handleUnlockConfig = async () => {
      if (!selectedEpisodeId) return
      try {
        await api.episodes.update(selectedEpisodeId, { lockedConfig: 'null' } as any)
        setEpisodeLockedConfig(null)
        toast({ title: 'AI配置已解锁', description: '将使用全局默认模型' })
      } catch (err) {
        toast({ title: '解锁失败', description: String(err), variant: 'destructive' })
      }
    }
  
    // ── Fetch episode data ─────────────────────────────────────
  
    // 可传入 override id：场景如“分集后切到新第一集”——此时闭包里
    // 捕获的 selectedEpisodeId 还是旧值，直接调用会 fetch 旧 id 报 404
    const fetchEpisode = useCallback(async (episodeIdOverride?: string) => {
      const targetId = episodeIdOverride ?? selectedEpisodeId
      if (!targetId) {
        setEpisodeLoading(false)
        return
      }
      setEpisodeLoading(true)
      try {
        const detail = await api.episodes.get(targetId)
        setCurrentEpisode(detail)
        // Sync local state from episode
        const serverRaw = detail.rawContent ?? ''
        const serverScript = detail.scriptContent ?? ''
        const sameEpisode = loadedEpisodeIdRef.current === targetId
        const localDirty = liveContentRef.current.raw !== loadedContentRef.current.raw || liveContentRef.current.script !== loadedContentRef.current.script
        if (!(sameEpisode && localDirty && (liveContentRef.current.raw !== serverRaw || liveContentRef.current.script !== serverScript))) {
          setRawContent(serverRaw)
          setScriptContent(serverScript)
          loadedContentRef.current = { raw: serverRaw, script: serverScript }
        }
        loadedEpisodeIdRef.current = targetId
        // Fetch characters & scenes & props + episodes list from drama
        if (selectedDramaId) {
          const dramaDetail = await api.dramas.get(selectedDramaId)
          setCurrentDrama(dramaDetail)
          setCharacters(dramaDetail.characters ?? [])
          setScenes(dramaDetail.scenes ?? [])
          setProps(dramaDetail.props ?? [])
          setDramaEpisodes(dramaDetail.episodes ?? [])
        }
        setStoryboards(detail.storyboards ?? [])
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        const status = (err as Error & { status?: number })?.status
        const isNotFound = status === 404 || /not found/i.test(msg)
  
        // ── 404 自愈：目标集已被删除（重新分集 replace / 其他端操作）──
        // 不再弹出死胡同报错，而是刷新剧集列表并自动切到第一个有效集；
        // 若项目下已无任何集，则清空状态回到「导入小说」空态。
        if (isNotFound && selectedDramaId) {
          try {
            const dramaDetail = await api.dramas.get(selectedDramaId)
            setCurrentDrama(dramaDetail)
            const eps = [...(dramaDetail.episodes ?? [])].sort(
              (a, b) => a.episodeNumber - b.episodeNumber
            )
            setDramaEpisodes(eps)
            setCharacters(dramaDetail.characters ?? [])
            setScenes(dramaDetail.scenes ?? [])
            setProps(dramaDetail.props ?? [])
  
            const fallback = eps[0]
            if (fallback && fallback.id !== targetId) {
              // 切到第一个有效集（selectedEpisodeId 变化会触发 effect 重新拉取）
              useAppStore.getState().navigateToEpisode(selectedDramaId, fallback.id)
              toast({
                title: `原集已不存在，已自动切换到第 ${fallback.episodeNumber} 集`,
                description: '该集可能已被重新分集替换，未保存的内容无法恢复',
              })
            } else if (!fallback) {
              // 项目下已无任何剧集 → 清空进入空态（剧本页显示导入小说卡片）
              setCurrentEpisode(null)
              setRawContent('')
              setScriptContent('')
              setStoryboards([])
              loadedContentRef.current = { raw: '', script: '' }
              loadedEpisodeIdRef.current = null
              toast({
                title: '项目暂无剧集',
                description: '原集已被删除，可在「剧本」页导入小说重新开始',
              })
            } else {
              // fallback 与目标相同仍 404 → 异常状态，按原错误处理
              throw err
            }
          } catch {
            toast({ title: '加载集数据失败', description: String(err), variant: 'destructive' })
          }
          return
        }
  
        toast({ title: '加载集数据失败', description: String(err), variant: 'destructive' })
      } finally {
        setEpisodeLoading(false)
      }
    }, [selectedEpisodeId, selectedDramaId, setCurrentEpisode, setCurrentDrama, toast])
  
    useEffect(() => {
      fetchEpisode()
    }, [fetchEpisode])
  
  return {
    handleLockConfig,
    handleUnlockConfig,
    fetchEpisode,
  }
}
