import { requestImageCostConfirm } from '@/components/image-cost-confirm'
import { referenceLockNotice } from '@/lib/reference-lock'
import { parseIdList } from '@/lib/storyboard-asset-refs'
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

export function createScriptAssetsHandlers(ctx: WorkspaceContext) {
  const { selectedDramaId, selectedEpisodeId, currentEpisode, setCurrentEpisode, currentDrama, setCurrentDrama, navigateToProject, aiLoading, setAiLoading, toast, perms, mainTab, setMainTab, settingsTab, setSettingsTab, filmTab, setFilmTab, scriptGenerating, setScriptGenerating, dramaEpisodes, setDramaEpisodes, switchingEpisode, setSwitchingEpisode, episodeLoading, setEpisodeLoading, splitOpen, setSplitOpen, rawContent, setRawContent, scriptContent, setScriptContent, loadedContentRef, liveContentRef, loadedEpisodeIdRef, pendingNav, setPendingNav, epQuery, setEpQuery, renumbering, setRenumbering, characters, setCharacters, scenes, setScenes, props, setProps, storyboards, setStoryboards, saving, setSaving, generatingCharImg, setGeneratingCharImg, generatingSceneImg, setGeneratingSceneImg, generatingShotImg, setGeneratingShotImg, generatingVideo, setGeneratingVideo, generatingTts, setGeneratingTts, copiedField, setCopiedField, uploadingField, setUploadingField, resultDialog, setResultDialog, agentOpen, setAgentOpen, importingAssets, setImportingAssets, showResultDialog, showBatchResult, pipelineStatus, setPipelineStatus, voices, setVoices, activeTtsProvider, setActiveTtsProvider, voiceSamples, setVoiceSamples, generatingSample, setGeneratingSample, agentExec, batchProgress, setBatchProgress, batchAbortRef, lastBatchFailed, setLastBatchFailed, generatingAllTts, setGeneratingAllTts, composing, setComposing, composingAll, setComposingAll, ffmpegAvailable, setFfmpegAvailable, merging, setMerging, mergeStatus, setMergeStatus, previewMode, setPreviewMode, currentPreviewShot, setCurrentPreviewShot, exporting, setExporting, previewVideoRef, previewAudioRef, gridState, setGridState, workspaceModels, setWorkspaceModel, initWorkspaceModels, episodeLockedConfig, setEpisodeLockedConfig, isConfigLocked, pollAbortRef , fetchEpisode, fetchMergeStatus, episode, getStepCompletionInfo, getPipelineStepStatus, pipelineCompletedCount, pipelineTotalCount, handleLockConfig, handleUnlockConfig, handleSaveRaw, handleSaveScript, handleGenerateScript, hasUnsavedChanges, performNav, requestNav, handleSaveAndContinue, handleDiscardAndContinue, handleRenumber, handleSwitchEpisode, handleNovelSplitDone, handleGenerateVideo, handleGenerateTts, handleGenerateAllVideos, handleGenerateAllCharImages, handleGenerateAllSceneImages, handleCopy, handleImportGlobalAssets, handleImportFromScriptWorkbench, handleUpload, handleGenerateAllTts, handleServerCompose, handleComposeShot, handleComposeAll, handleServerMerge, handleStartPreview, handlePreviewEnded, handleExport } = ctx
    // ── AI: Extract (via Agent) ─────────────────────────────────
  
    const handleExtract = async () => {
      if (!selectedEpisodeId || !selectedDramaId) return
      setAiLoading(true)
      try {
        await agentExec.startAgent(
          'extractor',
          selectedEpisodeId,
          selectedDramaId,
          '请从剧本中提取所有角色、场景和道具信息。先使用read_script_for_extraction读取剧本，再使用read_existing_characters、read_existing_scenes和read_existing_props查看已有数据，最后用save_characters、save_scenes和save_props保存提取结果（注意去重）。道具只提取对剧情有推动作用的关键道具。',
          { model: workspaceModels.llm || undefined }
        )
        // Check if agent reported an error
        const extractError = agentExec.errors['extractor']
        if (extractError) {
          toast({ title: '提取失败', description: extractError, variant: 'destructive' })
          return
        }
        await fetchEpisode()
        showResultDialog('success', '角色、场景与道具提取完成', 'AI已从剧本中提取角色、场景和道具信息，结果已自动保存。')
      } catch (err) {
        toast({ title: '提取失败', description: String(err), variant: 'destructive' })
      } finally {
        setAiLoading(false)
      }
    }
  
    // ── AI: Voice assign (via Agent) ─────────────────────────────
  
    const handleVoiceAssign = async () => {
      if (!selectedEpisodeId || !selectedDramaId) return
      setAiLoading(true)
      try {
        await agentExec.startAgent(
          'voice_assigner',
          selectedEpisodeId,
          selectedDramaId,
          '请为所有角色分配合适的TTS音色。先使用get_characters获取角色列表，使用list_available_voices获取可用音色，然后根据角色性别、年龄、性格特征为每个角色分配最合适的音色。',
          { model: workspaceModels.llm || undefined }
        )
        // Check if agent reported an error
        const voiceError = agentExec.errors['voice_assigner']
        if (voiceError) {
          toast({ title: '音色分配失败', description: voiceError, variant: 'destructive' })
          return
        }
        await fetchEpisode()
        showResultDialog('success', '音色分配完成', 'AI已为所有角色分配合适的TTS音色，结果已自动保存。')
      } catch (err) {
        toast({ title: '音色分配失败', description: String(err), variant: 'destructive' })
      } finally {
        setAiLoading(false)
      }
    }
  
    // ── Manual voice assignment ──────────────────────────────────
  
    const handleAssignVoice = async (characterId: string, voiceId: string) => {
      try {
        const res = await fetch(`/api/dramas/${selectedDramaId}/characters`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ characterId, voiceId }),
        })
        if (!res.ok) {
          const errData = await res.json().catch(() => ({ error: `HTTP ${res.status}` }))
          throw new Error(errData.error || `音色分配失败 (${res.status})`)
        }
        toast({ title: '音色已分配' })
        await fetchEpisode()
      } catch (err) {
        toast({ title: '音色分配失败', description: String(err), variant: 'destructive' })
      }
    }
  
    // ── Generate voice sample ────────────────────────────────────
  
    const handleGenerateVoiceSample = async (characterId: string, voiceId: string) => {
      setGeneratingSample(characterId)
      try {
        const result = await api.ai.generateVoiceSample(characterId, voiceId)
        setVoiceSamples((prev) => ({ ...prev, [characterId]: result.audioUrl }))
        toast({ title: '语音样例已生成' })
      } catch (err) {
        toast({ title: '语音样例生成失败', description: String(err), variant: 'destructive' })
      } finally {
        setGeneratingSample(null)
      }
    }
  
    // ── Batch generate samples ───────────────────────────────────
  
    const handleBatchGenerateSamples = async () => {
      const charactersWithVoice = characters.filter((c) => c.voiceId)
      if (charactersWithVoice.length === 0) {
        toast({ title: '没有已分配音色的角色' })
        return
      }
      setBatchProgress({ current: 0, total: charactersWithVoice.length, message: '生成语音样例中...' })
      let successCount = 0
      for (let i = 0; i < charactersWithVoice.length; i++) {
        const char = charactersWithVoice[i]
        setGeneratingSample(char.id)
        setBatchProgress({ current: i + 1, total: charactersWithVoice.length, message: `生成样例 ${i + 1}/${charactersWithVoice.length}...` })
        try {
          const result = await api.ai.generateVoiceSample(char.id, char.voiceId!)
          setVoiceSamples((prev) => ({ ...prev, [char.id]: result.audioUrl }))
          successCount++
        } catch {
          // Continue with next
        }
      }
      setGeneratingSample(null)
      setBatchProgress(null)
      toast({ title: `${successCount}/${charactersWithVoice.length}个语音样例生成完毕` })
    }
  
    // ── AI: Generate storyboard (via Agent) ──────────────────────
  
    const handleGenerateStoryboard = async () => {
      if (!selectedEpisodeId || !selectedDramaId) return
      setAiLoading(true)
      try {
        const result = await agentExec.startAgent(
          'storyboard_breaker',
          selectedEpisodeId,
          selectedDramaId,
          '请将剧本拆解为分镜序列。先使用read_storyboard_context读取剧本、角色和场景信息，然后为每个镜头生成完整的分镜数据。⚠️重要：每个分镜的imagePrompt必须是6维度专业英文提示词（风格+构图+角色+场景+光线+画质），videoPrompt必须使用3秒分段XML格式。一步到位，无需二次增强。最后用save_storyboards保存所有分镜。',
          { model: workspaceModels.llm || undefined }
        )
        // Check both top-level errors and tool errors
        const agentError = agentExec.errors['storyboard_breaker']
        if (agentError) {
          toast({ title: '分镜生成失败', description: agentError, variant: 'destructive' })
          return
        }
        if (result.hadErrors && result.toolErrors.length > 0) {
          // Show tool errors but still check if data was partially saved
          const errorSummary = result.toolErrors.slice(0, 3).join('; ')
          toast({ title: '分镜生成部分失败', description: errorSummary, variant: 'destructive' })
        }
        await fetchEpisode()
        // Verify storyboards were actually saved
        const detail = await api.episodes.get(selectedEpisodeId)
        const savedCount = detail.storyboards?.length ?? 0
        if (savedCount > 0) {
          if (result.hadErrors) {
            showResultDialog('warning', '分镜生成部分完成', `成功保存 ${savedCount} 个分镜镜头，但有部分错误。`, [
              `共 ${savedCount} 个镜头已保存`,
              '部分镜头可能需要手动调整',
              '可在下方列表中查看和编辑',
            ])
          } else {
            showResultDialog('success', '分镜生成完成', `成功生成 ${savedCount} 个分镜镜头，结果已保存。`, [
              `共 ${savedCount} 个镜头`,
              '每个镜头包含图片提示词和视频提示词',
              '可在下方列表中查看和编辑',
            ])
          }
        } else {
          // No storyboards saved — provide actionable diagnostics
          const agentError = agentExec.errors['storyboard_breaker']
          let diagInfo: string
          if (agentError) {
            // Top-level agent error (e.g., LLM timeout, API error)
            if (agentError.includes('超时') || agentError.includes('timeout') || agentError.includes('timed out')) {
              diagInfo = `LLM响应超时，模型生成时间过长。建议：1) 在设置中切换更快的模型；2) 缩短剧本后再试。错误：${agentError}`
            } else if (agentError.includes('未配置') || agentError.includes('API Key')) {
              diagInfo = `LLM供应商未配置或API Key无效。请在设置中检查API Key配置。错误：${agentError}`
            } else if (agentError.includes('429') || agentError.includes('rate')) {
              diagInfo = `API调用频率超限，请稍后重试。错误：${agentError}`
            } else {
              diagInfo = `Agent执行失败：${agentError}`
            }
          } else if (result.toolErrors.length > 0) {
            diagInfo = `工具执行错误：${result.toolErrors.slice(0, 3).join('；')}`
          } else {
            diagInfo = 'AI未能成功调用save_storyboards工具。可能原因：1) LLM输出被截断（max_tokens不够）——已自动调高至32768，请重试；2) LLM没有正确调用工具——已添加自动引导逻辑；3) 当前模型不支持function calling——请切换到支持function calling的模型（如GPT-4o、DeepSeek V4、Qwen3等）。建议：在设置中检查LLM模型是否支持工具调用。'
          }
          showResultDialog('error', '分镜生成失败', diagInfo)
        }
      } catch (err) {
        toast({ title: '分镜生成失败', description: String(err), variant: 'destructive' })
      } finally {
        setAiLoading(false)
      }
    }
  
    // ── AI: Enhance single shot prompt (via storyboard_breaker Agent) ──
  
    const handleEnhanceShotPrompt = async (storyboard: Storyboard) => {
      if (!selectedEpisodeId || !selectedDramaId) return
      setAiLoading(true)
      try {
        await agentExec.startAgent(
          'storyboard_breaker',
          selectedEpisodeId,
          selectedDramaId,
          `请为镜头${storyboard.shotNumber}重新生成更专业的imagePrompt和videoPrompt。先使用read_storyboard_context读取上下文，然后使用update_storyboard更新镜头${storyboard.shotNumber}的提示词。imagePrompt必须包含6个维度（风格+构图+角色+场景+光线+画质），videoPrompt必须使用XML格式。`,
          { model: workspaceModels.llm || undefined }
        )
        // Check if agent reported an error
        const enhanceError = agentExec.errors['storyboard_breaker']
        if (enhanceError) {
          toast({ title: '提示词增强失败', description: enhanceError, variant: 'destructive' })
          return
        }
        await fetchEpisode()
        showResultDialog('success', `镜头 ${storyboard.shotNumber} 提示词已增强`, 'AI已重新生成更专业的图片和视频提示词，结果已自动更新。')
      } catch (err) {
        toast({ title: '提示词增强失败', description: String(err), variant: 'destructive' })
      } finally {
        setAiLoading(false)
      }
    }
  
    // ── Update storyboard field (inline editing) ──────────────────
  
    const handleUpdateStoryboard = async (id: string, data: Partial<Storyboard>) => {
      try {
        await api.storyboards.update(id, data)
        await fetchEpisode()
      } catch (err) {
        toast({ title: '更新失败', description: String(err), variant: 'destructive' })
      }
    }
  
    // ── Client-side async polling helper ──────────────────────
  
    const pollAsyncTask = async (
      category: 'image' | 'video',
      taskId: string,
      interval = 5000,
      maxPolls = 60,
      signal?: AbortSignal
    ): Promise<{ imageBase64?: string; videoUrl?: string } | null> => {
      for (let i = 0; i < maxPolls; i++) {
        if (signal?.aborted) return null
        await new Promise((r) => setTimeout(r, interval))
        if (signal?.aborted) return null
        try {
          const pollResult = await api.ai.pollStatus(category, taskId, selectedDramaId ?? undefined)
          if (pollResult.status === 'completed') {
            return { imageBase64: pollResult.imageBase64, videoUrl: pollResult.videoUrl }
          }
          if (pollResult.status === 'failed') {
            throw new Error(pollResult.error || '生成失败')
          }
        } catch (err) {
          if (signal?.aborted) return null
          if (i === maxPolls - 1) throw err
        }
      }
      throw new Error('生成超时，请稍后重试')
    }
  
    // ── Client-side grid status polling helper ─────────────────
  
    const pollGridStatus = async (
      taskId: string,
      imageGenerationId: string | undefined,
      interval = 5000,
      maxPolls = 60
    ): Promise<{ imageUrl: string }> => {
      for (let i = 0; i < maxPolls; i++) {
        await new Promise((r) => setTimeout(r, interval))
        try {
          const result = await api.grid.status(taskId, imageGenerationId)
          if (result.status === 'completed' && result.imageUrl) {
            return { imageUrl: result.imageUrl }
          }
          if (result.status === 'failed') {
            throw new Error(result.error || '宫格图生成失败')
          }
        } catch (err) {
          if (i === maxPolls - 1) throw err
        }
      }
      throw new Error('宫格图生成超时，请稍后重试')
    }
  
    // ── AI: Generate scene image ───────────────────────────────
  
    const handleGenerateSceneImage = async (sceneId: string) => {
      if (!(await requestImageCostConfirm(1, '生成场景图', { episodeId: selectedEpisodeId ?? undefined, dramaId: selectedDramaId ?? undefined, referenceNotice: referenceLockNotice(scenes.find((s) => s.id === sceneId)) }))) return
      setGeneratingSceneImg(sceneId)
      try {
        const result = await api.ai.generateSceneImage(sceneId) as Record<string, unknown>
        if (result.status === 'processing' && result.taskId) {
          toast({ title: '场景图生成中...' })
          pollAbortRef.current?.abort()
          const controller = new AbortController()
          pollAbortRef.current = controller
          await pollAsyncTask('image', result.taskId as string, undefined, undefined, controller.signal)
        }
        toast({ title: '场景图已生成' })
        await fetchEpisode()
      } catch (err) {
        toast({ title: '场景图生成失败', description: String(err), variant: 'destructive' })
      } finally {
        setGeneratingSceneImg(null)
      }
    }
  
    // ── AI: Generate character image ───────────────────────────
  
    const handleGenerateCharImage = async (charId: string) => {
      if (!(await requestImageCostConfirm(1, '生成角色主图', { episodeId: selectedEpisodeId ?? undefined, dramaId: selectedDramaId ?? undefined, referenceNotice: referenceLockNotice(characters.find((c) => c.id === charId)) }))) return
      setGeneratingCharImg(charId)
      try {
        const result = await api.ai.generateCharacterImage(charId) as Record<string, unknown>
        if (result.status === 'processing' && result.taskId) {
          toast({ title: '角色头像生成中...' })
          pollAbortRef.current?.abort()
          const controller = new AbortController()
          pollAbortRef.current = controller
          await pollAsyncTask('image', result.taskId as string, undefined, undefined, controller.signal)
        }
        toast({ title: '角色头像已生成' })
        await fetchEpisode()
      } catch (err) {
        toast({ title: '头像生成失败', description: String(err), variant: 'destructive' })
      } finally {
        setGeneratingCharImg(null)
      }
    }
  
    // ── AI: Generate character sheet (三视图) ──────────────────
  
    const handleGenerateCharSheet = async (characterId: string) => {
      if (!(await requestImageCostConfirm(1, '生成角色设定图', { episodeId: selectedEpisodeId ?? undefined, dramaId: selectedDramaId ?? undefined, referenceNotice: referenceLockNotice(characters.find((c) => c.id === characterId)) }))) return
      setGeneratingCharImg(characterId)
      try {
        await api.ai.generateCharacterSheet(characterId)
        toast({ title: '角色设定图已生成' })
        await fetchEpisode()
      } catch (err) {
        toast({ title: '角色设定图生成失败', description: String(err), variant: 'destructive' })
      } finally {
        setGeneratingCharImg(null)
      }
    }
  
    // ── AI: Generate shot image ────────────────────────────────
  
    const handleGenerateShotImage = async (storyboard: Storyboard) => {
      if (!storyboard.imagePrompt) {
        toast({ title: '该镜头没有图片提示词', variant: 'destructive' })
        return
      }
      const citedCount = parseIdList(storyboard.characterIds).length + (storyboard.sceneId ? 1 : 0) + parseIdList(storyboard.propIds).length
      if (!(await requestImageCostConfirm(1, `生成镜头 ${storyboard.shotNumber} 图片`, { episodeId: selectedEpisodeId ?? undefined, dramaId: selectedDramaId ?? undefined, referenceNotice: citedCount > 0 ? `将引用本镜已选 ${citedCount} 项资产锚点（设定图/锁定参考图+圣经文本）作生成输入，仍按 1 张计费` : undefined }))) return
      setGeneratingShotImg(storyboard.id)
      try {
        const result = await api.ai.generateImage(
          storyboard.imagePrompt,
          '1024x576',
          selectedEpisodeId || undefined,
          storyboard.dialogueChar || undefined,
          undefined,
          storyboard.id,
        ) as Record<string, unknown>
        if (result.status === 'processing' && result.taskId) {
          toast({ title: `镜头 ${storyboard.shotNumber} 图片生成中...` })
          pollAbortRef.current?.abort()
          const controller = new AbortController()
          pollAbortRef.current = controller
          const pollResult = await pollAsyncTask('image', result.taskId as string, undefined, undefined, controller.signal)
          if (pollResult?.imageBase64) {
            await api.storyboards.update(storyboard.id, { firstFrameUrl: `data:image/png;base64,${pollResult.imageBase64}` })
          }
        } else {
          await api.storyboards.update(storyboard.id, { firstFrameUrl: result.imageUrl as string })
        }
        toast({ title: `镜头 ${storyboard.shotNumber} 图片已生成` })
        await fetchEpisode()
      } catch (err) {
        toast({ title: '图片生成失败', description: String(err), variant: 'destructive' })
      } finally {
        setGeneratingShotImg(null)
      }
    }
  
    // ── AI: Generate all shot images（统一批量执行器：并发2 / 可取消 / 失败收集）──
  
    const handleGenerateAllImages = async (onlyIds?: string[]) => {
      const pending: Storyboard[] = storyboards.filter(
        (s) => !s.firstFrameUrl && s.imagePrompt && (!onlyIds || onlyIds.includes(s.id))
      )
      if (pending.length === 0) {
        toast({ title: onlyIds ? '失败项已全部生成成功' : '没有可生成的镜头图片' })
        return
      }
      const citedShots = pending.filter((sb) => parseIdList(sb.characterIds).length > 0 || sb.sceneId || parseIdList(sb.propIds).length > 0).length
      if (!(await requestImageCostConfirm(pending.length, '批量生成镜头图片', { episodeId: selectedEpisodeId ?? undefined, dramaId: selectedDramaId ?? undefined, referenceNotice: citedShots > 0 ? `其中 ${citedShots} 个镜头将引用已选资产锚点作生成输入，仍按 ${pending.length} 张计费` : undefined }))) return
      const controller = new AbortController()
      batchAbortRef.current = controller
      setBatchProgress({ current: 0, total: pending.length, message: '生成图片中...', failed: 0, onCancel: () => controller.abort() })
      try {
        const result = await runBatch(
          pending,
          async (sb) => {
            setGeneratingShotImg(sb.id)
            try {
              const r = await api.ai.generateImage(
                sb.imagePrompt!,
                '1024x576',
                selectedEpisodeId || undefined,
                sb.dialogueChar || undefined,
                undefined,
                sb.id,
              ) as Record<string, unknown>
              if (r.status === 'processing' && r.taskId) {
                const pollResult = await pollAsyncTask('image', r.taskId as string, undefined, undefined, controller.signal)
                if (controller.signal.aborted) throw new Error('已取消')
                if (pollResult?.imageBase64) {
                  await api.storyboards.update(sb.id, { firstFrameUrl: `data:image/png;base64,${pollResult.imageBase64}` })
                } else {
                  throw new Error('异步图片未返回数据')
                }
              } else {
                await api.storyboards.update(sb.id, { firstFrameUrl: r.imageUrl as string })
              }
            } finally {
              setGeneratingShotImg(null)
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
                  ? `生成图片 ${processed}/${total}（失败 ${failed.length}）...`
                  : `生成图片 ${processed}/${total}...`,
                failed: failed.length,
                onCancel: () => controller.abort(),
              })
            },
          }
        )
        showBatchResult(
          'images',
          '镜头图片',
          result.failed.map((f) => ({ id: f.item.id, label: `镜头 ${f.item.shotNumber}`, error: f.error })),
          result.succeeded.length,
          pending.length,
          result.aborted
        )
        if (result.processed > 0) await fetchEpisode()
      } finally {
        batchAbortRef.current = null
        setGeneratingShotImg(null)
        setBatchProgress(null)
      }
    }
  
    // ── AI: Grid image generation ──────────────────────────────
  
    const handleGridGenerate = async (config: GridConfig) => {
      if (!selectedEpisodeId) return
      const { mode, rows, cols } = config
      const totalCells = rows * cols
  
      // Select shots without firstFrameUrl that have an imagePrompt
      const pendingShots = storyboards.filter((s) => !s.firstFrameUrl && s.imagePrompt)
      if (pendingShots.length === 0) {
        toast({ title: '没有可生成宫格图的镜头（需要未生成图片且有提示词的镜头）' })
        return
      }
  
      // Take up to totalCells shots
      const shotsToUse = pendingShots.slice(0, totalCells)
      if (shotsToUse.length === 0) {
        toast({ title: '没有可用的镜头' })
        return
      }
  
      if (!(await requestImageCostConfirm(1, `生成 ${rows}×${cols} 宫格图（1 张拼图，覆盖 ${shotsToUse.length} 个镜头）`, { episodeId: selectedEpisodeId ?? undefined, dramaId: selectedDramaId ?? undefined }))) return
      setGridState((prev) => ({ ...prev, isGeneratingGrid: true, gridConfig: config }))
      setBatchProgress({ current: 0, total: shotsToUse.length, message: '生成宫格图中...' })
  
      try {
        // Build cell prompts from shot imagePrompts
        const cellPrompts = shotsToUse.map((s) => s.imagePrompt!)
        const shotIds = shotsToUse.map((s) => s.id)
  
        // Build combined grid prompt
        const promptParts = cellPrompts.map((p, i) => `Cell [${Math.floor(i / cols) + 1},${(i % cols) + 1}] (position ${i + 1}): ${p}`)
        const modeLabels: Record<string, string> = {
          first_frame: 'Each cell depicts the FIRST FRAME (opening shot) of a storyboard sequence.',
          first_last: 'Odd-numbered cells depict FIRST FRAMES, even-numbered cells depict LAST FRAMES.',
          multi_ref: 'All cells are reference frames from the same scene. Maintain visual consistency.',
        }
        const combinedPrompt = [
          `A ${rows}x${cols} grid layout image consisting of ${totalCells} evenly spaced cells.`,
          'Each cell contains an independent cinematic film still, separated by thin white grid lines.',
          modeLabels[mode] || modeLabels['first_frame']!,
          '',
          'Cell contents:',
          ...promptParts,
          '',
          'IMPORTANT: Generate as a single image with visible grid structure. Consistent cinematic style, 8K quality.',
        ].join('\n')
  
        // Generate the grid image
        const genResult = await api.grid.generate({
          episodeId: selectedEpisodeId,
          dramaId: selectedDramaId || undefined,
          prompt: combinedPrompt,
          rows,
          cols,
          cellPrompts,
          shotIds,
          gridMode: mode,
        })
  
        let gridImageUrl = genResult.imageUrl
  
        // Handle async generation
        if (genResult.status === 'processing' && genResult.taskId) {
          setBatchProgress({ current: 0, total: shotsToUse.length, message: '宫格图异步生成中，等待结果...' })
          const pollResult = await pollGridStatus(genResult.taskId, genResult.imageGenerationId)
          gridImageUrl = pollResult.imageUrl
        }
  
        if (!gridImageUrl) {
          throw new Error('宫格图生成完成但未返回图片')
        }
  
        // Split the grid image and assign to storyboards
        setGridState((prev) => ({ ...prev, isGeneratingGrid: false, isSplittingGrid: true }))
        setBatchProgress({ current: 0, total: shotsToUse.length, message: '分割宫格图中...' })
  
        const assignments = shotsToUse.map((s, i) => ({
          cellIndex: i,
          storyboardId: s.id,
          frameType: 'first_frame' as const,
        }))
  
        await api.grid.split({
          imageUrl: gridImageUrl,
          rows,
          cols,
          assignments,
        })
  
        toast({ title: `宫格图生成完成，已分配 ${shotsToUse.length} 张镜头图片` })
      } catch (err) {
        toast({ title: '宫格图生成失败', description: String(err), variant: 'destructive' })
      } finally {
        setGridState((prev) => ({ ...prev, isGeneratingGrid: false, isSplittingGrid: false }))
        setBatchProgress(null)
        await fetchEpisode()
      }
    }
  
  return {
    handleExtract,
    handleVoiceAssign,
    handleAssignVoice,
    handleGenerateVoiceSample,
    handleBatchGenerateSamples,
    handleGenerateStoryboard,
    handleEnhanceShotPrompt,
    handleUpdateStoryboard,
    pollAsyncTask,
    pollGridStatus,
    handleGenerateSceneImage,
    handleGenerateCharImage,
    handleGenerateCharSheet,
    handleGenerateShotImage,
    handleGenerateAllImages,
    handleGridGenerate,
  }
}
