import { useEffect, useState, useCallback, useRef, useMemo } from 'react'
import { useAppStore, type EpisodeDetail, type Character, type Scene, type Prop, type Storyboard, type LockedConfig, type Episode } from '@/lib/store'
import { api } from '@/lib/api'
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

export function useCoreNavigationHandlers(ctx: WorkspaceContext) {
  const { selectedDramaId, selectedEpisodeId, currentEpisode, setCurrentEpisode, currentDrama, setCurrentDrama, navigateToProject, aiLoading, setAiLoading, toast, perms, mainTab, setMainTab, settingsTab, setSettingsTab, filmTab, setFilmTab, scriptGenerating, setScriptGenerating, dramaEpisodes, setDramaEpisodes, switchingEpisode, setSwitchingEpisode, episodeLoading, setEpisodeLoading, splitOpen, setSplitOpen, rawContent, setRawContent, scriptContent, setScriptContent, loadedContentRef, liveContentRef, loadedEpisodeIdRef, pendingNav, setPendingNav, epQuery, setEpQuery, renumbering, setRenumbering, characters, setCharacters, scenes, setScenes, props, setProps, storyboards, setStoryboards, saving, setSaving, generatingCharImg, setGeneratingCharImg, generatingSceneImg, setGeneratingSceneImg, generatingShotImg, setGeneratingShotImg, generatingVideo, setGeneratingVideo, generatingTts, setGeneratingTts, copiedField, setCopiedField, uploadingField, setUploadingField, resultDialog, setResultDialog, agentOpen, setAgentOpen, importingAssets, setImportingAssets, showResultDialog, showBatchResult, pipelineStatus, setPipelineStatus, voices, setVoices, activeTtsProvider, setActiveTtsProvider, voiceSamples, setVoiceSamples, generatingSample, setGeneratingSample, agentExec, batchProgress, setBatchProgress, batchAbortRef, lastBatchFailed, setLastBatchFailed, generatingAllTts, setGeneratingAllTts, composing, setComposing, composingAll, setComposingAll, ffmpegAvailable, setFfmpegAvailable, merging, setMerging, mergeStatus, setMergeStatus, previewMode, setPreviewMode, currentPreviewShot, setCurrentPreviewShot, exporting, setExporting, previewVideoRef, previewAudioRef, gridState, setGridState, workspaceModels, setWorkspaceModel, initWorkspaceModels, episodeLockedConfig, setEpisodeLockedConfig, isConfigLocked, pollAbortRef , fetchEpisode, fetchMergeStatus, episode, pollAsyncTask, handleLockConfig, handleUnlockConfig, handleExtract, handleVoiceAssign, handleAssignVoice, handleGenerateVoiceSample, handleBatchGenerateSamples, handleGenerateStoryboard, handleEnhanceShotPrompt, handleUpdateStoryboard, handleGenerateSceneImage, handleGenerateCharImage, handleGenerateCharSheet, handleGenerateShotImage, handleGenerateAllImages, handleGridGenerate, handleGenerateVideo, handleGenerateTts, handleGenerateAllVideos, handleGenerateAllCharImages, handleGenerateAllSceneImages, handleCopy, handleImportGlobalAssets, handleImportFromScriptWorkbench, handleUpload, handleGenerateAllTts, handleServerCompose, handleComposeShot, handleComposeAll, handleServerMerge, handleStartPreview, handlePreviewEnded, handleExport } = ctx
    // ── Pipeline step completion info (for sidebar badges) ─────
  
    const getStepCompletionInfo = useCallback(
      (key: PipelineStepKey): string => {
        switch (key) {
          case 'script:raw':
            return rawContent.trim() ? '已完成' : '待输入'
          case 'script:rewrite':
            return scriptContent.trim() ? '已完成' : '待改写'
          case 'script:extract':
            return characters.length > 0 || scenes.length > 0 ? `${characters.length} 角色 · ${scenes.length} 场景` : '待提取'
          case 'script:voice':
            return characters.some((c) => c.voiceId) ? `${characters.filter((c) => c.voiceId).length}/${characters.length} 已分配` : '待分配'
          case 'script:storyboard':
            return storyboards.length > 0 ? `${storyboards.length} 镜头` : '待生成'
          case 'prod:chars':
            return characters.length > 0 ? `${characters.filter((c) => c.imageUrl).length}/${characters.length} 形象` : '待生成'
          case 'prod:scenes':
            return scenes.length > 0 ? `${scenes.filter((s) => s.imageUrl).length}/${scenes.length} 图片` : '待生成'
          case 'prod:dubbing':
            return storyboards.filter((s) => s.dialogue).length > 0 ? `${storyboards.filter((s) => s.ttsAudioUrl).length}/${storyboards.filter((s) => s.dialogue).length} 配音` : '待生成'
          case 'prod:shots':
            return storyboards.length > 0 ? `${storyboards.filter((s) => s.firstFrameUrl).length}/${storyboards.length} 帧图` : '待生成'
          case 'prod:videos':
            return storyboards.length > 0 ? `${storyboards.filter((s) => s.videoUrl).length}/${storyboards.length} 视频` : '待生成'
          case 'prod:compose':
            return storyboards.some((s) => s.videoUrl) ? `${storyboards.filter((s) => s.composedUrl).length}/${storyboards.filter((s) => s.videoUrl).length} 合成` : '待合成'
          case 'export:merge':
            return storyboards.some((s) => s.composedUrl || s.videoUrl) ? '可导出' : '待合成'
          default:
            return ''
        }
      },
      [rawContent, scriptContent, characters, scenes, storyboards]
    )
  
    // ── Pipeline step status helper ────────────────────────────
  
    const getPipelineStepStatus = useCallback(
      (key: PipelineStepKey): 'pending' | 'active' | 'completed' => {
        if (pipelineStatus?.pipeline?.[key]) {
          const status = pipelineStatus.pipeline[key].status
          // api.ts already maps: done→completed, partial→active, pending→pending
          if (status === 'completed') return 'completed'
          if (status === 'active') return 'active'
          return 'pending'
        }
        return 'pending'
      },
      [pipelineStatus]
    )
  
    const pipelineCompletedCount = pipelineStatus?.completedSteps ?? 0
    const pipelineTotalCount = pipelineStatus?.totalSteps ?? 12
  
    // ── Pipeline step navigation — replaced by 4 main tabs ─────
  
    // ── Save raw content ─────────────────────────────────────────
  
    const handleSaveRaw = async () => {
      if (!selectedEpisodeId) return
      setSaving(true)
      try {
        await api.episodes.update(selectedEpisodeId, { rawContent })
        loadedContentRef.current = { ...loadedContentRef.current, raw: rawContent }
        toast({ title: '内容已保存' })
        fetchEpisode()
      } catch (err) {
        toast({ title: '保存失败', description: String(err), variant: 'destructive' })
      } finally {
        setSaving(false)
      }
    }
  
    // ── Save script content ────────────────────────────────────
  
    const handleSaveScript = async () => {
      if (!selectedEpisodeId) return
      setSaving(true)
      try {
        await api.episodes.update(selectedEpisodeId, { scriptContent })
        loadedContentRef.current = { ...loadedContentRef.current, script: scriptContent }
        toast({ title: '剧本已保存' })
        fetchEpisode()
      } catch (err) {
        toast({ title: '保存失败', description: String(err), variant: 'destructive' })
      } finally {
        setSaving(false)
      }
    }
  
    // ── AI: Generate / re-confirm script from this episode's novel chapters ──
    // Calls the dedicated /generate-script endpoint which builds a Toonflow-style
    // prompt from the episode's chapters (sourceChapterIds) on the server.
  
    const handleGenerateScript = async (opts: { duration: string; instruction: string }) => {
      if (!selectedEpisodeId) return
      setScriptGenerating(true)
      setAiLoading(true)
      try {
        const result = await api.episodes.generateScript(selectedEpisodeId, { ...opts, modelSelection: workspaceModels.llm || undefined })
        if (!result.scriptContent) {
          throw new Error('AI 返回空结果')
        }
        setScriptContent(result.scriptContent)
        await fetchEpisode()
        toast({ title: '剧本生成完成', description: '可在左侧分场大纲中查看场景结构，或直接编辑正文。' })
      } catch (err) {
        toast({ title: '剧本生成失败', description: String(err), variant: 'destructive' })
      } finally {
        setScriptGenerating(false)
        setAiLoading(false)
      }
    }
  
    // ── Episode switching (header selector) ────────────────────
  
    const hasUnsavedChanges = rawContent !== loadedContentRef.current.raw || scriptContent !== loadedContentRef.current.script
    const performNav = (nav: PendingNav) => {
      if (nav.type === 'episode') { if (selectedDramaId) useAppStore.getState().navigateToEpisode(selectedDramaId, nav.id) }
      else if (nav.type === 'project') { if (selectedDramaId) navigateToProject(selectedDramaId) }
      else setSplitOpen(true)
    }
    const requestNav = (nav: PendingNav) => { if (hasUnsavedChanges) setPendingNav(nav); else performNav(nav) }
    const handleSaveAndContinue = async () => {
      if (!selectedEpisodeId) return
      setSaving(true)
      try {
        await api.episodes.update(selectedEpisodeId, { rawContent, scriptContent })
        loadedContentRef.current = { raw: rawContent, script: scriptContent }
        const nav = pendingNav; setPendingNav(null); if (nav) performNav(nav)
      } catch (err) { toast({ title: '保存失败', description: String(err), variant: 'destructive' }) }
      finally { setSaving(false) }
    }
    const handleDiscardAndContinue = () => { const nav = pendingNav; setPendingNav(null); if (nav) performNav(nav) }
    const handleRenumber = async () => {
      if (!selectedDramaId) return
      setRenumbering(true)
      try { const res = await api.dramas.renumberEpisodes(selectedDramaId); toast({ title: '集号已整理', description: `共 ${res.total} 集，调整了 ${res.changed} 个编号` }); await fetchEpisode() }
      catch (err) { toast({ title: '整理集号失败', description: String(err), variant: 'destructive' }) }
      finally { setRenumbering(false) }
    }
    const handleSwitchEpisode = async (episodeId: string) => {
      if (!selectedDramaId || episodeId === selectedEpisodeId) return
      requestNav({ type: 'episode', id: episodeId })
    }
  
    // ── 小说分集完成：刷新剧集并切到新第一集（顶栏弹窗与剧本页内嵌卡片共用）──
    // replace 语义下旧空集已被删除，必须切到新集避免 fetch 旧 id 404
  
    const handleNovelSplitDone = async (result: NovelImportResult) => {
      if (!selectedDramaId) return
      const first = [...result.episodes].sort((a, b) => a.episodeNumber - b.episodeNumber)[0]
      if (first) {
        setSwitchingEpisode(true)
        try {
          const { navigateToEpisode } = useAppStore.getState()
          navigateToEpisode(selectedDramaId, first.id)
        } finally {
          setSwitchingEpisode(false)
        }
        // 幂等刷新：显式传入新集 id，避免闭包捕获旧 selectedEpisodeId 导致 404
        await fetchEpisode(first.id)
      } else {
        // 理论上不会发生（分集至少返回一集）；兜底：不 fetch 旧集 id，
        // 直接刷新剧集列表，若旧集已被删除由 fetchEpisode 的 404 自愈接管
        await fetchEpisode()
      }
    }
  
  return {
    getStepCompletionInfo,
    getPipelineStepStatus,
    pipelineCompletedCount,
    pipelineTotalCount,
    handleSaveRaw,
    handleSaveScript,
    handleGenerateScript,
    hasUnsavedChanges,
    performNav,
    requestNav,
    handleSaveAndContinue,
    handleDiscardAndContinue,
    handleRenumber,
    handleSwitchEpisode,
    handleNovelSplitDone,
  }
}
