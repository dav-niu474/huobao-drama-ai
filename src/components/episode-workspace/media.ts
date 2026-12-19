import { requestImageCostConfirm } from '@/components/image-cost-confirm'
import { batchReferenceLockNotice } from '@/lib/reference-lock'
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

export function createMediaHandlers(ctx: WorkspaceContext) {
  const { selectedDramaId, selectedEpisodeId, currentEpisode, setCurrentEpisode, currentDrama, setCurrentDrama, navigateToProject, aiLoading, setAiLoading, toast, perms, mainTab, setMainTab, settingsTab, setSettingsTab, filmTab, setFilmTab, scriptGenerating, setScriptGenerating, dramaEpisodes, setDramaEpisodes, switchingEpisode, setSwitchingEpisode, episodeLoading, setEpisodeLoading, splitOpen, setSplitOpen, rawContent, setRawContent, scriptContent, setScriptContent, loadedContentRef, liveContentRef, loadedEpisodeIdRef, pendingNav, setPendingNav, epQuery, setEpQuery, renumbering, setRenumbering, characters, setCharacters, scenes, setScenes, props, setProps, storyboards, setStoryboards, saving, setSaving, generatingCharImg, setGeneratingCharImg, generatingSceneImg, setGeneratingSceneImg, generatingShotImg, setGeneratingShotImg, generatingVideo, setGeneratingVideo, generatingTts, setGeneratingTts, copiedField, setCopiedField, uploadingField, setUploadingField, resultDialog, setResultDialog, agentOpen, setAgentOpen, importingAssets, setImportingAssets, showResultDialog, showBatchResult, pipelineStatus, setPipelineStatus, voices, setVoices, activeTtsProvider, setActiveTtsProvider, voiceSamples, setVoiceSamples, generatingSample, setGeneratingSample, agentExec, batchProgress, setBatchProgress, batchAbortRef, lastBatchFailed, setLastBatchFailed, generatingAllTts, setGeneratingAllTts, composing, setComposing, composingAll, setComposingAll, ffmpegAvailable, setFfmpegAvailable, merging, setMerging, mergeStatus, setMergeStatus, previewMode, setPreviewMode, currentPreviewShot, setCurrentPreviewShot, exporting, setExporting, previewVideoRef, previewAudioRef, gridState, setGridState, workspaceModels, setWorkspaceModel, initWorkspaceModels, episodeLockedConfig, setEpisodeLockedConfig, isConfigLocked, pollAbortRef , fetchEpisode, fetchMergeStatus, episode, pollAsyncTask, getStepCompletionInfo, getPipelineStepStatus, pipelineCompletedCount, pipelineTotalCount, handleLockConfig, handleUnlockConfig, handleSaveRaw, handleSaveScript, handleGenerateScript, hasUnsavedChanges, performNav, requestNav, handleSaveAndContinue, handleDiscardAndContinue, handleRenumber, handleSwitchEpisode, handleNovelSplitDone, handleExtract, handleVoiceAssign, handleAssignVoice, handleGenerateVoiceSample, handleBatchGenerateSamples, handleGenerateStoryboard, handleEnhanceShotPrompt, handleUpdateStoryboard, handleGenerateSceneImage, handleGenerateCharImage, handleGenerateCharSheet, handleGenerateShotImage, handleGenerateAllImages, handleGridGenerate, handleServerCompose, handleComposeShot, handleComposeAll, handleServerMerge, handleStartPreview, handlePreviewEnded, handleExport } = ctx
    // ── AI: Generate video for a storyboard ────────────────────
  
    const handleGenerateVideo = async (storyboard: Storyboard) => {
      if (!storyboard.videoPrompt && !storyboard.imagePrompt) {
        toast({ title: '该镜头没有视频提示词', variant: 'destructive' })
        return
      }
      setGeneratingVideo(storyboard.id)
      try {
        const prompt = storyboard.videoPrompt ?? storyboard.imagePrompt ?? ''
        const result = await api.ai.generateVideo(storyboard.id, prompt, storyboard.firstFrameUrl ?? undefined) as Record<string, unknown>
        if (result.status === 'processing' && result.taskId) {
          toast({ title: `镜头 ${storyboard.shotNumber} 视频生成中...` })
          pollAbortRef.current?.abort()
          const controller = new AbortController()
          pollAbortRef.current = controller
          // 持久化轮询结果：poll-status 返回的 videoUrl 已转存至文件存储，
          // 必须写回 storyboard.videoUrl，否则异步供应商的结果会丢失
          const polled = await pollAsyncTask('video', result.taskId as string, 10000, 60, controller.signal)
          if (controller.signal.aborted) return
          if (polled?.videoUrl) {
            await api.storyboards.update(storyboard.id, { videoUrl: polled.videoUrl })
          }
        }
        toast({ title: `镜头 ${storyboard.shotNumber} 视频已生成` })
        await fetchEpisode()
      } catch (err) {
        toast({ title: '视频生成失败', description: String(err), variant: 'destructive' })
      } finally {
        setGeneratingVideo(null)
      }
    }
  
    // ── AI: Generate TTS for a storyboard ───────────────────────
  
    const handleGenerateTts = async (storyboard: Storyboard) => {
      if (!storyboard.dialogue) {
        toast({ title: '该镜头没有对白', variant: 'destructive' })
        return
      }
      setGeneratingTts(storyboard.id)
      try {
        let voiceId: string | undefined
        if (storyboard.dialogueChar) {
          const character = characters.find(
            (c) => c.name.toLowerCase() === storyboard.dialogueChar!.toLowerCase()
          )
          if (character?.voiceId) {
            voiceId = character.voiceId
          }
        }
        await api.ai.generateTts(storyboard.id, storyboard.dialogue, voiceId)
        toast({ title: `镜头 ${storyboard.shotNumber} 配音已生成` })
        await fetchEpisode()
      } catch (err) {
        toast({ title: '配音生成失败', description: String(err), variant: 'destructive' })
      } finally {
        setGeneratingTts(null)
      }
    }
  
    // ── AI: Generate all videos（串行执行 / 可取消 / 失败收集）──
  
    const handleGenerateAllVideos = async (onlyIds?: string[]) => {
      const pending: Storyboard[] = storyboards.filter(
        (s) => !s.videoUrl && (s.videoPrompt || s.imagePrompt) && (!onlyIds || onlyIds.includes(s.id))
      )
      if (pending.length === 0) {
        toast({ title: onlyIds ? '失败项已全部生成成功' : '没有可生成的镜头视频（需要镜头有视频提示词）' })
        return
      }
      const controller = new AbortController()
      batchAbortRef.current = controller
      setBatchProgress({ current: 0, total: pending.length, message: '生成视频中...', failed: 0, onCancel: () => controller.abort() })
      try {
        const result = await runBatch(
          pending,
          async (sb) => {
            setGeneratingVideo(sb.id)
            try {
              const prompt = sb.videoPrompt ?? sb.imagePrompt ?? ''
              const r = await api.ai.generateVideo(sb.id, prompt, sb.firstFrameUrl ?? undefined) as Record<string, unknown>
              if (r.status === 'processing' && r.taskId) {
                const polled = await pollAsyncTask('video', r.taskId as string, 10000, 60, controller.signal)
                if (controller.signal.aborted) throw new Error('已取消')
                // 持久化异步供应商的视频结果（poll-status 已转存至文件存储）
                if (polled?.videoUrl) {
                  await api.storyboards.update(sb.id, { videoUrl: polled.videoUrl })
                }
              }
            } finally {
              setGeneratingVideo(null)
            }
          },
          {
            // 视频单价高且供应商限流严格，保持串行
            concurrency: 1,
            signal: controller.signal,
            onItemDone: (_ok, failed, processed, total) => {
              setBatchProgress({
                current: processed,
                total,
                message: failed.length > 0
                  ? `生成视频 ${processed}/${total}（失败 ${failed.length}）...`
                  : `生成视频 ${processed}/${total}...`,
                failed: failed.length,
                onCancel: () => controller.abort(),
              })
            },
          }
        )
        showBatchResult(
          'videos',
          '镜头视频',
          result.failed.map((f) => ({ id: f.item.id, label: `镜头 ${f.item.shotNumber}`, error: f.error })),
          result.succeeded.length,
          pending.length,
          result.aborted
        )
        if (result.processed > 0) await fetchEpisode()
      } finally {
        batchAbortRef.current = null
        setGeneratingVideo(null)
        setBatchProgress(null)
      }
    }
  
    // ── AI: Batch generate all character images（修复旧版无控制并发 forEach 竞态）──
  
    const handleGenerateAllCharImages = async (onlyIds?: string[]) => {
      const charsPending: Character[] = characters.filter((c) => !c.imageUrl && (!onlyIds || onlyIds.includes(c.id)))
      if (charsPending.length === 0) {
        toast({ title: onlyIds ? '失败项已全部生成成功' : '所有角色都已有图片' })
        return
      }
      if (!(await requestImageCostConfirm(charsPending.length, '批量生成角色主图', { episodeId: selectedEpisodeId ?? undefined, dramaId: selectedDramaId ?? undefined, referenceNotice: batchReferenceLockNotice(charsPending) }))) return
      const controller = new AbortController()
      batchAbortRef.current = controller
      setBatchProgress({ current: 0, total: charsPending.length, message: '生成角色图片中...', failed: 0, onCancel: () => controller.abort() })
      try {
        const result = await runBatch(
          charsPending,
          async (char) => {
            setGeneratingCharImg(char.id)
            try {
              const r = await api.ai.generateCharacterImage(char.id) as Record<string, unknown>
              if (r.status === 'processing' && r.taskId) {
                await pollAsyncTask('image', r.taskId as string, undefined, undefined, controller.signal)
                if (controller.signal.aborted) throw new Error('已取消')
              }
            } finally {
              setGeneratingCharImg(null)
            }
          },
          {
            concurrency: 2,
            signal: controller.signal,
            onItemDone: (_ok, failed, processed, total) => {
              setBatchProgress({
                current: processed,
                total,
                message: failed.length > 0
                  ? `生成角色头像 ${processed}/${total}（失败 ${failed.length}）...`
                  : `生成角色头像 ${processed}/${total}...`,
                failed: failed.length,
                onCancel: () => controller.abort(),
              })
            },
          }
        )
        showBatchResult(
          'charImages',
          '角色图片',
          result.failed.map((f) => ({ id: f.item.id, label: `角色「${f.item.name}」`, error: f.error })),
          result.succeeded.length,
          charsPending.length,
          result.aborted
        )
        if (result.processed > 0) await fetchEpisode()
      } finally {
        batchAbortRef.current = null
        setGeneratingCharImg(null)
        setBatchProgress(null)
      }
    }
  
    // ── AI: Batch generate all scene images（修复旧版无控制并发 forEach 竞态）──
  
    const handleGenerateAllSceneImages = async (onlyIds?: string[]) => {
      const scenesPending: Scene[] = scenes.filter((s) => !s.imageUrl && (!onlyIds || onlyIds.includes(s.id)))
      if (scenesPending.length === 0) {
        toast({ title: onlyIds ? '失败项已全部生成成功' : '所有场景都已有图片' })
        return
      }
      if (!(await requestImageCostConfirm(scenesPending.length, '批量生成场景图', { episodeId: selectedEpisodeId ?? undefined, dramaId: selectedDramaId ?? undefined, referenceNotice: batchReferenceLockNotice(scenesPending) }))) return
      const controller = new AbortController()
      batchAbortRef.current = controller
      setBatchProgress({ current: 0, total: scenesPending.length, message: '生成场景图片中...', failed: 0, onCancel: () => controller.abort() })
      try {
        const result = await runBatch(
          scenesPending,
          async (scene) => {
            setGeneratingSceneImg(scene.id)
            try {
              const r = await api.ai.generateSceneImage(scene.id) as Record<string, unknown>
              if (r.status === 'processing' && r.taskId) {
                await pollAsyncTask('image', r.taskId as string, undefined, undefined, controller.signal)
                if (controller.signal.aborted) throw new Error('已取消')
              }
            } finally {
              setGeneratingSceneImg(null)
            }
          },
          {
            concurrency: 2,
            signal: controller.signal,
            onItemDone: (_ok, failed, processed, total) => {
              setBatchProgress({
                current: processed,
                total,
                message: failed.length > 0
                  ? `生成场景图 ${processed}/${total}（失败 ${failed.length}）...`
                  : `生成场景图 ${processed}/${total}...`,
                failed: failed.length,
                onCancel: () => controller.abort(),
              })
            },
          }
        )
        showBatchResult(
          'sceneImages',
          '场景图片',
          result.failed.map((f) => ({ id: f.item.id, label: `场景「${f.item.location}」`, error: f.error })),
          result.succeeded.length,
          scenesPending.length,
          result.aborted
        )
        if (result.processed > 0) await fetchEpisode()
      } finally {
        batchAbortRef.current = null
        setGeneratingSceneImg(null)
        setBatchProgress(null)
      }
    }
  
    // ── Copy to clipboard ──────────────────────────────────────
  
    const handleCopy = async (text: string, fieldId: string) => {
      try {
        await navigator.clipboard.writeText(text)
        setCopiedField(fieldId)
        toast({ title: '已复制到剪贴板' })
        setTimeout(() => setCopiedField(null), 2000)
      } catch {
        toast({ title: '复制失败', variant: 'destructive' })
      }
    }
  
    // ── PR-F: Import global assets ──────────────────────────────
  
    const handleImportGlobalAssets = async () => {
      if (!selectedEpisodeId) return
      setImportingAssets(true)
      try {
        const result = await api.episodes.importAssets(selectedEpisodeId, true)
        toast({
          title: '全局素材导入完成',
          description: `已导入 ${result.imported.characters} 角色、${result.imported.scenes} 场景、${result.imported.props} 道具`,
        })
        await fetchEpisode()
      } catch (err) {
        toast({ title: '导入全局素材失败', description: String(err), variant: 'destructive' })
      } finally {
        setImportingAssets(false)
      }
    }
  
    // ── PR-F: Import from Script Workbench (fill rawContent) ────
  
    const handleImportFromScriptWorkbench = async () => {
      if (!selectedEpisodeId || !episode) return
      setImportingAssets(true)
      try {
        // The import-assets API will fill rawContent from novel chapters
        await api.episodes.importAssets(selectedEpisodeId, false)
        // Reload episode to get the filled rawContent
        await fetchEpisode()
        toast({ title: '已从剧本工作台导入内容', description: '原始内容已自动填充' })
      } catch (err) {
        toast({ title: '导入失败', description: String(err), variant: 'destructive' })
      } finally {
        setImportingAssets(false)
      }
    }
  
    // ── Upload local file ──────────────────────────────────────
  
    const handleUpload = async (
      file: File,
      options: UploadOptions,
      fieldKey: string
    ) => {
      setUploadingField(fieldKey)
      try {
        await api.upload.file(file, options)
        toast({ title: options.fieldType === 'lockedReferenceImage' ? '参考图已上传并锁定' : '上传成功', description: options.fieldType === 'lockedReferenceImage' ? '后续生成将以它作参考输入，仍按生成张数计费' : undefined })
        await fetchEpisode()
      } catch (err) {
        toast({ title: '上传失败', description: String(err), variant: 'destructive' })
      } finally {
        setUploadingField(null)
      }
    }
  
    // ── Generate all TTS（并发3 / 可取消 / 失败收集）────────────
  
    const handleGenerateAllTts = async (onlyIds?: string[]) => {
      const pending: Storyboard[] = storyboards.filter(
        (s) => s.dialogue && !s.ttsAudioUrl && (!onlyIds || onlyIds.includes(s.id))
      )
      if (pending.length === 0) {
        toast({ title: onlyIds ? '失败项已全部生成成功' : '没有可生成的配音（需要镜头有对白）' })
        return
      }
      const controller = new AbortController()
      batchAbortRef.current = controller
      setGeneratingAllTts(true)
      setBatchProgress({ current: 0, total: pending.length, message: '生成配音中...', failed: 0, onCancel: () => controller.abort() })
      try {
        const result = await runBatch(
          pending,
          async (sb) => {
            setGeneratingTts(sb.id)
            try {
              // Resolve voiceId from character lookup (same as single-shot handler)
              let voiceId: string | undefined
              if (sb.dialogueChar) {
                const character = characters.find(
                  (c) => c.name.toLowerCase() === sb.dialogueChar!.toLowerCase()
                )
                if (character?.voiceId) {
                  voiceId = character.voiceId
                }
              }
              await api.ai.generateTts(sb.id, sb.dialogue!, voiceId)
            } finally {
              setGeneratingTts(null)
            }
          },
          {
            concurrency: 3,
            signal: controller.signal,
            onItemDone: (_ok, failed, processed, total) => {
              setBatchProgress({
                current: processed,
                total,
                message: failed.length > 0
                  ? `生成配音 ${processed}/${total}（失败 ${failed.length}）...`
                  : `生成配音 ${processed}/${total}...`,
                failed: failed.length,
                onCancel: () => controller.abort(),
              })
            },
          }
        )
        showBatchResult(
          'tts',
          '镜头配音',
          result.failed.map((f) => ({ id: f.item.id, label: `镜头 ${f.item.shotNumber}`, error: f.error })),
          result.succeeded.length,
          pending.length,
          result.aborted
        )
        if (result.processed > 0) await fetchEpisode()
      } finally {
        batchAbortRef.current = null
        setGeneratingTts(null)
        setBatchProgress(null)
        setGeneratingAllTts(false)
      }
    }
  
  return {
    handleGenerateVideo,
    handleGenerateTts,
    handleGenerateAllVideos,
    handleGenerateAllCharImages,
    handleGenerateAllSceneImages,
    handleCopy,
    handleImportGlobalAssets,
    handleImportFromScriptWorkbench,
    handleUpload,
    handleGenerateAllTts,
  }
}
