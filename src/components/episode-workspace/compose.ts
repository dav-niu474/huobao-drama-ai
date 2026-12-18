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

export function createComposeHandlers(ctx: WorkspaceContext) {
  const { selectedDramaId, selectedEpisodeId, currentEpisode, setCurrentEpisode, currentDrama, setCurrentDrama, navigateToProject, aiLoading, setAiLoading, toast, perms, mainTab, setMainTab, settingsTab, setSettingsTab, filmTab, setFilmTab, scriptGenerating, setScriptGenerating, dramaEpisodes, setDramaEpisodes, switchingEpisode, setSwitchingEpisode, episodeLoading, setEpisodeLoading, splitOpen, setSplitOpen, rawContent, setRawContent, scriptContent, setScriptContent, loadedContentRef, liveContentRef, loadedEpisodeIdRef, pendingNav, setPendingNav, epQuery, setEpQuery, renumbering, setRenumbering, characters, setCharacters, scenes, setScenes, props, setProps, storyboards, setStoryboards, saving, setSaving, generatingCharImg, setGeneratingCharImg, generatingSceneImg, setGeneratingSceneImg, generatingShotImg, setGeneratingShotImg, generatingVideo, setGeneratingVideo, generatingTts, setGeneratingTts, copiedField, setCopiedField, uploadingField, setUploadingField, resultDialog, setResultDialog, agentOpen, setAgentOpen, importingAssets, setImportingAssets, showResultDialog, showBatchResult, pipelineStatus, setPipelineStatus, voices, setVoices, activeTtsProvider, setActiveTtsProvider, voiceSamples, setVoiceSamples, generatingSample, setGeneratingSample, agentExec, batchProgress, setBatchProgress, batchAbortRef, lastBatchFailed, setLastBatchFailed, generatingAllTts, setGeneratingAllTts, composing, setComposing, composingAll, setComposingAll, ffmpegAvailable, setFfmpegAvailable, merging, setMerging, mergeStatus, setMergeStatus, previewMode, setPreviewMode, currentPreviewShot, setCurrentPreviewShot, exporting, setExporting, previewVideoRef, previewAudioRef, gridState, setGridState, workspaceModels, setWorkspaceModel, initWorkspaceModels, episodeLockedConfig, setEpisodeLockedConfig, isConfigLocked, pollAbortRef , fetchEpisode, fetchMergeStatus, episode, pollAsyncTask, getStepCompletionInfo, getPipelineStepStatus, pipelineCompletedCount, pipelineTotalCount, handleLockConfig, handleUnlockConfig, handleSaveRaw, handleSaveScript, handleGenerateScript, hasUnsavedChanges, performNav, requestNav, handleSaveAndContinue, handleDiscardAndContinue, handleRenumber, handleSwitchEpisode, handleNovelSplitDone, handleExtract, handleVoiceAssign, handleAssignVoice, handleGenerateVoiceSample, handleBatchGenerateSamples, handleGenerateStoryboard, handleEnhanceShotPrompt, handleUpdateStoryboard, handleGenerateSceneImage, handleGenerateCharImage, handleGenerateCharSheet, handleGenerateShotImage, handleGenerateAllImages, handleGridGenerate, handleGenerateVideo, handleGenerateTts, handleGenerateAllVideos, handleGenerateAllCharImages, handleGenerateAllSceneImages, handleCopy, handleImportGlobalAssets, handleImportFromScriptWorkbench, handleUpload, handleGenerateAllTts } = ctx
    // ── Server-side FFmpeg compose (single shot) ────────────────
  
    const handleServerCompose = async (storyboard: Storyboard): Promise<boolean> => {
      if (!selectedEpisodeId || !storyboard.videoUrl) return false
      try {
        const res = await fetch(`/api/episodes/${selectedEpisodeId}/compose`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ storyboardId: storyboard.id, mode: 'server' }),
        })
        if (res.ok) {
          const data = await res.json()
          if (data.composedUrl) {
            await api.storyboards.update(storyboard.id, { composedUrl: data.composedUrl })
            return true
          }
          // If source is server but no composedUrl returned, still update from storyboard
          if (data.storyboard?.composedUrl) {
            await fetchEpisode()
            return true
          }
        }
        if (res.status === 501) {
          // FFmpeg not available on server — signal fallback
          setFfmpegAvailable(false)
          return false
        }
        // Other server error — fallback
        return false
      } catch {
        return false
      }
    }
  
    // ── Compose a single shot (server FFmpeg first, client fallback) ──
  
    const handleComposeShot = async (storyboard: Storyboard, opts?: { throwOnError?: boolean }) => {
      if (!storyboard.videoUrl) {
        toast({ title: '该镜头没有视频，无法合成', variant: 'destructive' })
        if (opts?.throwOnError) throw new Error('该镜头没有视频')
        return
      }
      setComposing(storyboard.id)
      try {
        // Try server-side FFmpeg compose first if available
        if (ffmpegAvailable) {
          const serverOk = await handleServerCompose(storyboard)
          if (serverOk) {
            toast({ title: `镜头 ${storyboard.shotNumber} 已合成（FFmpeg 服务端）` })
            await fetchEpisode()
            return
          }
          // Server compose failed or FFmpeg unavailable — fallback to client-side
          console.warn('Server compose failed, falling back to client-side')
        }
  
        // ── Client-side compose (Canvas + MediaRecorder) ──
        const canvas = document.createElement('canvas')
        canvas.width = 1024
        canvas.height = 576
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('Canvas context not available')
  
        const videoEl = document.createElement('video')
        videoEl.crossOrigin = 'anonymous'
        videoEl.playsInline = true
        videoEl.muted = true
        videoEl.src = storyboard.videoUrl
  
        await new Promise<void>((resolve, reject) => {
          videoEl.onloadeddata = () => resolve()
          videoEl.onerror = () => reject(new Error('Failed to load video'))
        })
  
        const canvasStream = canvas.captureStream(30)
        let audioCtx: AudioContext | null = null
        let mixedStream: MediaStream | null = null
  
        if (storyboard.ttsAudioUrl) {
          try {
            audioCtx = new AudioContext()
            const videoSource = audioCtx.createMediaElementSource(
              Object.assign(document.createElement('video'), {
                crossOrigin: 'anonymous',
                src: storyboard.videoUrl,
              })
            )
            const ttsAudioEl = new Audio(storyboard.ttsAudioUrl)
            const ttsSource = audioCtx.createMediaElementSource(ttsAudioEl)
            const dest = audioCtx.createMediaStreamDestination()
            videoSource.connect(dest)
            ttsSource.connect(dest)
            videoSource.connect(audioCtx.destination)
            ttsSource.connect(audioCtx.destination)
            const audioTracks = dest.stream.getAudioTracks()
            const videoTracks = canvasStream.getVideoTracks()
            mixedStream = new MediaStream([...videoTracks, ...audioTracks])
          } catch {
            console.warn('Audio mixing failed, composing without TTS audio')
          }
        }
  
        const outputStream = mixedStream || canvasStream
        const recorder = new MediaRecorder(outputStream, {
          mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
            ? 'video/webm;codecs=vp9'
            : 'video/webm',
          videoBitsPerSecond: 5000000,
        })
  
        const chunks: Blob[] = []
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunks.push(e.data)
        }
  
        const blob = await new Promise<Blob>((resolve, reject) => {
          recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }))
          recorder.onerror = reject
          recorder.start()
        })
  
        videoEl.currentTime = 0
        await new Promise<void>((resolveCompose) => {
          const drawFrame = () => {
            if (videoEl.paused || videoEl.ended) {
              ctx!.drawImage(videoEl, 0, 0, canvas.width, canvas.height)
              if (storyboard.dialogue) {
                ctx!.fillStyle = 'rgba(0,0,0,0.6)'
                ctx!.fillRect(0, canvas.height - 60, canvas.width, 60)
                ctx!.fillStyle = 'white'
                ctx!.font = 'bold 20px sans-serif'
                ctx!.textAlign = 'center'
                const subtitleText = storyboard.dialogueChar
                  ? `${storyboard.dialogueChar}：${storyboard.dialogue}`
                  : storyboard.dialogue
                ctx!.fillText(subtitleText, canvas.width / 2, canvas.height - 25)
              }
              return
            }
            ctx!.drawImage(videoEl, 0, 0, canvas.width, canvas.height)
            if (storyboard.dialogue) {
              ctx!.fillStyle = 'rgba(0,0,0,0.6)'
              ctx!.fillRect(0, canvas.height - 60, canvas.width, 60)
              ctx!.fillStyle = 'white'
              ctx!.font = 'bold 20px sans-serif'
              ctx!.textAlign = 'center'
              const subtitleText = storyboard.dialogueChar
                ? `${storyboard.dialogueChar}：${storyboard.dialogue}`
                : storyboard.dialogue
              ctx!.fillText(subtitleText, canvas.width / 2, canvas.height - 25)
            }
            requestAnimationFrame(drawFrame)
          }
          videoEl.onplay = () => drawFrame()
          videoEl.onended = () => {
            drawFrame()
            setTimeout(() => resolveCompose(), 100)
          }
          videoEl.play().catch(() => resolveCompose())
        })
  
        recorder.stop()
        const composedBlob = await blob
        const reader = new FileReader()
        const composedUrl = await new Promise<string>((resolve) => {
          reader.onload = () => resolve(reader.result as string)
          reader.readAsDataURL(composedBlob)
        })
  
        await api.storyboards.update(storyboard.id, { composedUrl })
        if (audioCtx) audioCtx.close().catch(() => {})
        toast({ title: `镜头 ${storyboard.shotNumber} 已合成（WebM 客户端）` })
        await fetchEpisode()
      } catch (err) {
        if (opts?.throwOnError) throw err
        toast({ title: '合成失败', description: String(err), variant: 'destructive' })
      } finally {
        setComposing(null)
      }
    }
  
    // ── Compose all shots（可取消 / 失败收集 / FFmpeg 可用时并发2）──
  
    const handleComposeAll = async (onlyIds?: string[]) => {
      const composable: Storyboard[] = storyboards.filter(
        (s) => s.videoUrl && !s.composedUrl && (!onlyIds || onlyIds.includes(s.id))
      )
      if (composable.length === 0) {
        toast({ title: onlyIds ? '失败项已全部合成成功' : '没有可合成的镜头（需要有视频）' })
        return
      }
      setComposingAll(true)
      const mode = ffmpegAvailable ? 'FFmpeg' : 'WebM'
      const controller = new AbortController()
      batchAbortRef.current = controller
      setBatchProgress({ current: 0, total: composable.length, message: `合成中（${mode}）...`, failed: 0, onCancel: () => controller.abort() })
      try {
        const result = await runBatch(
          composable,
          async (sb) => {
            setComposing(sb.id)
            try {
              if (ffmpegAvailable) {
                const ok = await handleServerCompose(sb)
                if (!ok) throw new Error('服务端 FFmpeg 合成失败')
              } else {
                // 客户端 Canvas 合成依赖 MediaRecorder/音频上下文，保持串行且错误上抛
                await handleComposeShot(sb, { throwOnError: true })
              }
            } finally {
              setComposing(null)
            }
          },
          {
            concurrency: ffmpegAvailable ? 2 : 1,
            signal: controller.signal,
            onItemDone: (_ok, failed, processed, total) => {
              setBatchProgress({
                current: processed,
                total,
                message: failed.length > 0
                  ? `合成镜头 ${processed}/${total}（失败 ${failed.length}）...`
                  : `合成镜头 ${processed}/${total}（${mode} 字幕+配音）...`,
                failed: failed.length,
                onCancel: () => controller.abort(),
              })
            },
          }
        )
        showBatchResult(
          'compose',
          '镜头合成',
          result.failed.map((f) => ({ id: f.item.id, label: `镜头 ${f.item.shotNumber}`, error: f.error })),
          result.succeeded.length,
          composable.length,
          result.aborted
        )
        if (result.processed > 0) await fetchEpisode()
      } finally {
        batchAbortRef.current = null
        setComposing(null)
        setBatchProgress(null)
        setComposingAll(false)
      }
    }
  
    // ── Server-side merge all composed shots ────────────────────
  
    const handleServerMerge = async () => {
      if (!selectedEpisodeId) return
      if (!ffmpegAvailable) {
        toast({ title: 'FFmpeg 不可用，无法合并成片', description: '服务端 FFmpeg 未安装，请使用导出功能替代。', variant: 'destructive' })
        return
      }
      const shotsWithVideo = storyboards.filter((s) => s.composedUrl || s.videoUrl)
      if (shotsWithVideo.length === 0) {
        toast({ title: '没有可合并的镜头视频', variant: 'destructive' })
        return
      }
      setMerging(true)
      setBatchProgress({ current: 0, total: 1, message: '合并成片中（FFmpeg）...' })
      try {
        const res = await fetch(`/api/episodes/${selectedEpisodeId}/merge`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        })
        if (res.ok) {
          const data = await res.json()
          const mergeInfo = data.merge
          toast({
            title: '合并成片完成',
            description: mergeInfo
              ? `${mergeInfo.shotsMerged ?? '全部'}个镜头，时长 ${mergeInfo.duration ?? 0}秒`
              : undefined,
          })
          await fetchEpisode()
          await fetchMergeStatus()
        } else if (res.status === 501) {
          setFfmpegAvailable(false)
          toast({ title: 'FFmpeg 不可用', description: '服务端 FFmpeg 未安装。', variant: 'destructive' })
        } else {
          const data = await res.json().catch(() => ({}))
          toast({ title: '合并失败', description: data.error || '未知错误', variant: 'destructive' })
        }
      } catch (err) {
        toast({ title: '合并失败', description: String(err), variant: 'destructive' })
      } finally {
        setMerging(false)
        setBatchProgress(null)
      }
    }
  
    // ── Preview all shots in sequence ───────────────────────────
  
    const handleStartPreview = () => {
      const videoShots = storyboards.filter((s) => s.videoUrl)
      if (videoShots.length === 0) {
        toast({ title: '没有可预览的镜头视频', variant: 'destructive' })
        return
      }
      setCurrentPreviewShot(0)
      setPreviewMode(true)
    }
  
    const handlePreviewEnded = () => {
      const videoShots = storyboards.filter((s) => s.videoUrl)
      if (currentPreviewShot < videoShots.length - 1) {
        setCurrentPreviewShot((prev) => prev + 1)
      } else {
        setPreviewMode(false)
        setCurrentPreviewShot(0)
      }
    }
  
    // ── Export final video ──────────────────────────────────────
  
    const handleExport = async () => {
      if (!perms.canExport) {
        toast({ title: '导出功能需要专业版', description: '免费用户无法导出成片，请升级专业版。', variant: 'destructive' })
        return
      }
      // 优先：服务端 FFmpeg 已合成整集成片 → 直接下载 MP4（含配音与字幕）
      if (episode?.videoUrl) {
        try {
          setExporting(true)
          const res = await fetch(episode.videoUrl)
          if (!res.ok) throw new Error(`下载失败 (${res.status})`)
          const blob = await res.blob()
          const url = URL.createObjectURL(blob)
          const a = document.createElement('a')
          a.href = url
          a.download = `${currentEpisode?.title || 'episode'}_${currentEpisode?.episodeNumber ?? ''}成片.mp4`
          document.body.appendChild(a); a.click(); document.body.removeChild(a)
          URL.revokeObjectURL(url)
          toast({ title: '成片已导出（MP4）' })
          return
        } catch (err) {
          toast({ title: '成片下载失败，将回退到逐镜导出', description: String(err), variant: 'destructive' })
        } finally {
          setExporting(false)
        }
      }
      const videoShots = storyboards.filter((s) => s.composedUrl || s.videoUrl)
      if (videoShots.length === 0) {
        toast({ title: '没有可导出的镜头视频', variant: 'destructive' })
        return
      }
      setExporting(true)
      try {
        const canvas = document.createElement('canvas')
        canvas.width = 1024
        canvas.height = 576
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('Canvas context not available')
        const canvasStream = canvas.captureStream(30)
        const recorder = new MediaRecorder(canvasStream, {
          mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm',
          videoBitsPerSecond: 5000000,
        })
        const chunks: Blob[] = []
        recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data) }
        const blob = await new Promise<Blob>((resolve, reject) => {
          recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }))
          recorder.onerror = reject
          recorder.start()
        })
        const tempVideo = document.createElement('video')
        tempVideo.crossOrigin = 'anonymous'
        tempVideo.playsInline = true
        tempVideo.muted = true
        for (let i = 0; i < videoShots.length; i++) {
          const shot = videoShots[i]
          const videoSource = shot.composedUrl || shot.videoUrl!
          setBatchProgress({ current: i + 1, total: videoShots.length, message: `导出镜头 ${i + 1}/${videoShots.length}...` })
          await new Promise<void>((resolveShot) => {
            tempVideo.src = videoSource
            tempVideo.onloadeddata = () => { tempVideo.play() }
            tempVideo.onended = () => { resolveShot() }
            tempVideo.onerror = () => { resolveShot() }
            const drawFrame = () => {
              if (tempVideo.paused || tempVideo.ended) {
                ctx!.drawImage(tempVideo, 0, 0, canvas.width, canvas.height)
                if (shot.dialogue) {
                  ctx!.fillStyle = 'rgba(0,0,0,0.6)'; ctx!.fillRect(0, canvas.height - 60, canvas.width, 60)
                  ctx!.fillStyle = 'white'; ctx!.font = 'bold 20px sans-serif'; ctx!.textAlign = 'center'
                  ctx!.fillText(shot.dialogueChar ? `${shot.dialogueChar}：${shot.dialogue}` : shot.dialogue, canvas.width / 2, canvas.height - 25)
                }
                return
              }
              ctx!.drawImage(tempVideo, 0, 0, canvas.width, canvas.height)
              if (shot.dialogue) {
                ctx!.fillStyle = 'rgba(0,0,0,0.6)'; ctx!.fillRect(0, canvas.height - 60, canvas.width, 60)
                ctx!.fillStyle = 'white'; ctx!.font = 'bold 20px sans-serif'; ctx!.textAlign = 'center'
                ctx!.fillText(shot.dialogueChar ? `${shot.dialogueChar}：${shot.dialogue}` : shot.dialogue, canvas.width / 2, canvas.height - 25)
              }
              requestAnimationFrame(drawFrame)
            }
            tempVideo.onplay = () => { drawFrame() }
          })
          await new Promise((r) => setTimeout(r, 300))
        }
        recorder.stop()
        const resultBlob = await blob
        const url = URL.createObjectURL(resultBlob)
        const a = document.createElement('a')
        a.href = url; a.download = `${currentEpisode?.title || 'episode'}_export.webm`
        document.body.appendChild(a); a.click(); document.body.removeChild(a)
        URL.revokeObjectURL(url)
        toast({ title: '导出完成' })
      } catch (err) {
        toast({ title: '导出失败', description: String(err), variant: 'destructive' })
      } finally {
        setExporting(false)
        setBatchProgress(null)
      }
    }
  
  return {
    handleServerCompose,
    handleComposeShot,
    handleComposeAll,
    handleServerMerge,
    handleStartPreview,
    handlePreviewEnded,
    handleExport,
  }
}
