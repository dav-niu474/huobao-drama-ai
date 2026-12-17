import { db } from '@/lib/db'
import { userIdContext } from '@/lib/ai-config'
import { PIPELINE_STEPS_ORDER, STEP_LABELS } from './definitions'
import type { BatchState, BatchStatusResponse, PipelineStep } from './definitions'
import {
  executeRawContent,
  executeScriptRewrite,
  executeExtract,
  executeVoiceAssign,
  executeStoryboard,
} from './script-steps'
import {
  executeCharacterImages,
  executeSceneImages,
  executeDubbing,
  executeShotFrames,
  executeVideos,
  executeCompose,
  executeMerge,
} from './production-steps'

// ── Helper: Resolve base URL for internal API calls ───────────

function getBaseUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
}

class BatchPipelineManager {
  private batches: Map<string, BatchState> = new Map()
  private abortControllers: Map<string, AbortController> = new Map()
  private pauseResolvers: Map<string, () => void> = new Map()
  /**
   * 发起批次的用户会话 Cookie（用于内部 API 调用鉴权）。
   * 仅保存在服务端内存，不参与任何状态响应序列化。
   */
  private authCookies: Map<string, string> = new Map()

  /**
   * Start batch pipeline execution for a drama
   */
  async startBatch(
    dramaId: string,
    episodeIds?: string[],
    steps?: string[],
    options?: { authCookie?: string }
  ): Promise<BatchState> {
    // If there's already a running batch for this drama, return it
    const existing = this.batches.get(dramaId)
    if (existing && existing.status === 'running') {
      return existing
    }

    // Get episodes
    const whereClause: Record<string, unknown> = { dramaId }
    if (episodeIds && episodeIds.length > 0) {
      whereClause.id = { in: episodeIds }
    }

    const episodes = await db.episode.findMany({
      where: whereClause,
      orderBy: { episodeNumber: 'asc' },
      select: {
        id: true,
        episodeNumber: true,
        title: true,
        rawContent: true,
        scriptContent: true,
        scriptStatus: true,
        extractStatus: true,
        storyboardStatus: true,
        globalAssetsImported: true,
        sourceChapterIds: true,
      },
    })

    if (episodes.length === 0) {
      throw new Error('No episodes found for this drama')
    }

    // Filter steps to execute
    const stepsToExecute = steps && steps.length > 0
      ? PIPELINE_STEPS_ORDER.filter((s) => steps!.includes(s))
      : [...PIPELINE_STEPS_ORDER]

    const totalSteps = stepsToExecute.length

    // Create batch state
    const batchState: BatchState = {
      dramaId,
      status: 'running',
      totalEpisodes: episodes.length,
      completedEpisodes: 0,
      currentEpisodeIndex: 0,
      currentStep: STEP_LABELS[stepsToExecute[0]] || '准备中',
      episodes: episodes.map((ep) => ({
        episodeId: ep.id,
        episodeNumber: ep.episodeNumber,
        title: ep.title,
        status: 'pending',
        completedSteps: 0,
        totalSteps,
        currentStep: null,
      })),
      startedAt: new Date(),
    }

    this.batches.set(dramaId, batchState)

    // 保存发起者的会话 Cookie（内部 API 调用转发鉴权用）
    if (options?.authCookie) {
      this.authCookies.set(dramaId, options.authCookie)
    }

    // Create abort controller
    const controller = new AbortController()
    this.abortControllers.set(dramaId, controller)

    // ── 解析剧集归属用户，并在其 ALS 上下文中执行整个批次 ──
    // 后台执行会丢失请求级 AsyncLocalStorage 上下文，导致 aiClient
    // 无法解析用户级供应商配置；这里显式恢复。
    const drama = await db.drama.findUnique({
      where: { id: dramaId },
      select: { userId: true },
    })
    const dramaUserId = drama?.userId ?? undefined

    const runExecution = () =>
      this.executeBatch(dramaId, episodes, stepsToExecute, controller.signal)
        .catch((err) => {
          console.error(`[BatchPipeline] Batch execution failed:`, err)
          const state = this.batches.get(dramaId)
          if (state) {
            state.status = 'failed'
            state.error = err instanceof Error ? err.message : String(err)
          }
        })
        .finally(() => {
          // 批次结束后清理会话 Cookie，避免长期驻留内存
          this.authCookies.delete(dramaId)
        })

    // Start execution in the background (non-blocking)
    if (dramaUserId) {
      userIdContext.run(dramaUserId, runExecution)
    } else {
      runExecution()
    }

    return batchState
  }

  /**
   * Pause a running batch
   */
  async pauseBatch(dramaId: string): Promise<void> {
    const state = this.batches.get(dramaId)
    if (!state) throw new Error('No batch found for this drama')
    if (state.status !== 'running') throw new Error('Batch is not running')

    state.status = 'paused'
    // The execution loop will check this and pause
  }

  /**
   * Resume a paused batch
   */
  async resumeBatch(dramaId: string): Promise<void> {
    const state = this.batches.get(dramaId)
    if (!state) throw new Error('No batch found for this drama')
    if (state.status !== 'paused') throw new Error('Batch is not paused')

    state.status = 'running'

    // Resolve the pause promise if one exists
    const resolver = this.pauseResolvers.get(dramaId)
    if (resolver) {
      resolver()
      this.pauseResolvers.delete(dramaId)
    }
  }

  /**
   * Get current batch status
   */
  getStatus(dramaId: string): BatchState | null {
    return this.batches.get(dramaId) ?? null
  }

  /**
   * Get batch status as API response format
   */
  getStatusResponse(dramaId: string): BatchStatusResponse | null {
    const state = this.batches.get(dramaId)
    if (!state) return null

    const completedEpisodes = state.episodes.filter(
      (e) => e.status === 'completed'
    ).length

    const totalStepsAll = state.episodes.reduce((s, e) => s + e.totalSteps, 0)
    const completedStepsAll = state.episodes.reduce((s, e) => s + e.completedSteps, 0)
    const progressPercent =
      totalStepsAll > 0 ? Math.round((completedStepsAll / totalStepsAll) * 100) : 0

    return {
      batchId: state.dramaId,
      status: state.status,
      totalEpisodes: state.totalEpisodes,
      completedEpisodes,
      currentEpisode: state.currentEpisodeIndex + 1,
      currentStep: state.currentStep,
      progressPercent,
      episodes: state.episodes,
    }
  }

  // ── Internal: Authenticated internal API call ─────────────
  // 之前直接 fetch 内部路由但不携带会话 Cookie，所有 requireAuth 的
  // 生成路由都返回 401，制作步骤被静默跳过（当步骤已“完成”）。
  // 现在转发发起批次的用户会话 Cookie，并在非 2xx 时抛出错误。
  private async internalApi(
    dramaId: string,
    path: string,
    body?: unknown
  ): Promise<Record<string, unknown>> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    const cookie = this.authCookies.get(dramaId)
    if (cookie) headers['Cookie'] = cookie

    const res = await fetch(`${getBaseUrl()}${path}`, {
      method: 'POST',
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
    if (!res.ok) {
      const text = await res.text().catch(() => 'Unknown error')
      throw new Error(`内部API调用失败 (HTTP ${res.status}) ${path}: ${text.slice(0, 200)}`)
    }
    return res.json().catch(() => ({}))
  }

  // ── Internal: Execute the batch ──────────────────────────────

  private async executeBatch(
    dramaId: string,
    episodes: Array<{
      id: string
      episodeNumber: number
      title: string
      rawContent: string | null
      scriptContent: string | null
      scriptStatus: string
      extractStatus: string
      storyboardStatus: string
      globalAssetsImported: boolean
      sourceChapterIds: string | null
    }>,
    stepsToExecute: PipelineStep[],
    signal: AbortSignal
  ): Promise<void> {
    const state = this.batches.get(dramaId)!
    console.log(`[BatchPipeline] Starting batch for drama ${dramaId}: ${episodes.length} episodes, ${stepsToExecute.length} steps`)

    for (let i = 0; i < episodes.length; i++) {
      // Check abort
      if (signal.aborted) {
        state.status = 'failed'
        state.error = 'Batch was aborted'
        return
      }

      // Check pause
      await this.checkPause(dramaId)
      if (state.status === 'failed') return

      const episode = episodes[i]
      state.currentEpisodeIndex = i
      state.episodes[i].status = 'running'

      console.log(`[BatchPipeline] Processing episode ${episode.episodeNumber}: ${episode.title}`)

      try {
        await this.executeEpisode(episode, dramaId, stepsToExecute, signal, state, i)
        state.episodes[i].status = 'completed'
        state.completedEpisodes = i + 1
      } catch (err) {
        console.error(`[BatchPipeline] Episode ${episode.episodeNumber} failed:`, err)
        state.episodes[i].status = 'failed'
        state.episodes[i].error = err instanceof Error ? err.message : String(err)
        // Continue with next episode
        state.completedEpisodes = i + 1
      }
    }

    // All episodes processed
    state.status = state.episodes.every((e) => e.status === 'completed')
      ? 'completed'
      : state.episodes.some((e) => e.status === 'completed')
        ? 'completed' // Mark as completed even if some failed
        : 'failed'

    state.currentStep = 'completed'
    console.log(`[BatchPipeline] Batch completed for drama ${dramaId}: ${state.completedEpisodes}/${state.totalEpisodes} episodes`)
  }

  // ── Internal: Execute pipeline for a single episode ──────────

  private async executeEpisode(
    episode: {
      id: string
      episodeNumber: number
      title: string
      rawContent: string | null
      scriptContent: string | null
      scriptStatus: string
      extractStatus: string
      storyboardStatus: string
      globalAssetsImported: boolean
      sourceChapterIds: string | null
    },
    dramaId: string,
    stepsToExecute: PipelineStep[],
    signal: AbortSignal,
    batchState: BatchState,
    episodeIndex: number
  ): Promise<void> {
    for (let stepIdx = 0; stepIdx < stepsToExecute.length; stepIdx++) {
      // Check abort
      if (signal.aborted) throw new Error('Batch was aborted')

      // Check pause
      await this.checkPause(dramaId)
      if (batchState.status === 'failed') throw new Error('Batch failed')

      const step = stepsToExecute[stepIdx]
      const stepLabel = STEP_LABELS[step]
      batchState.currentStep = stepLabel
      batchState.episodes[episodeIndex].currentStep = stepLabel

      console.log(`[BatchPipeline] Episode ${episode.episodeNumber}, Step: ${stepLabel}`)

      try {
        await this.executeStep(episode, dramaId, step, signal)
        batchState.episodes[episodeIndex].completedSteps = stepIdx + 1
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err)
        console.error(`[BatchPipeline] Step ${stepLabel} failed for episode ${episode.episodeNumber}:`, err)
        // Mark step as failed but continue to next step
        // This is a soft failure — the episode continues
        batchState.episodes[episodeIndex].completedSteps = stepIdx + 1
        // 记录步骤错误明细，供前端展示与排查（不再静默丢弃）
        const errors = batchState.episodes[episodeIndex].stepErrors || []
        errors.push(`${stepLabel}: ${errMsg.slice(0, 300)}`)
        batchState.episodes[episodeIndex].stepErrors = errors
      }
    }

    batchState.episodes[episodeIndex].currentStep = null
  }

  // ── Internal: Execute a single pipeline step ─────────────────

  private async executeStep(
    episode: {
      id: string
      episodeNumber: number
      title: string
      rawContent: string | null
      scriptContent: string | null
      scriptStatus: string
      extractStatus: string
      storyboardStatus: string
      globalAssetsImported: boolean
      sourceChapterIds: string | null
    },
    dramaId: string,
    step: PipelineStep,
    _signal: AbortSignal
  ): Promise<void> {
    switch (step) {
      case 'script:raw':
        await executeRawContent(episode, dramaId)
        break
      case 'script:rewrite':
        await executeScriptRewrite(episode, dramaId)
        break
      case 'script:extract':
        await executeExtract(episode, dramaId)
        break
      case 'script:voice':
        await executeVoiceAssign(episode, dramaId)
        break
      case 'script:storyboard':
        await executeStoryboard(episode, dramaId)
        break
      case 'prod:chars':
        await executeCharacterImages(episode, dramaId, this.internalApi.bind(this))
        break
      case 'prod:scenes':
        await executeSceneImages(episode, dramaId, this.internalApi.bind(this))
        break
      case 'prod:dubbing':
        await executeDubbing(episode, dramaId, this.internalApi.bind(this))
        break
      case 'prod:shots':
        await executeShotFrames(episode, dramaId, this.internalApi.bind(this))
        break
      case 'prod:videos':
        await executeVideos(episode, dramaId, this.internalApi.bind(this))
        break
      case 'prod:compose':
        await executeCompose(episode, dramaId, this.internalApi.bind(this))
        break
      case 'export:merge':
        await executeMerge(episode, dramaId, this.internalApi.bind(this))
        break
      default:
        console.warn(`[BatchPipeline] Unknown step: ${step}`)
    }
  }

  // ── Internal: Check if batch is paused and wait ──────────────

  private async checkPause(dramaId: string, signal?: AbortSignal): Promise<void> {
    const state = this.batches.get(dramaId)
    if (!state || state.status !== 'paused') return

    // Wait until resumed
    return new Promise<void>((resolve) => {
      this.pauseResolvers.set(dramaId, resolve)
      // Also set a timeout to re-check periodically
      const interval = setInterval(() => {
        const currentState = this.batches.get(dramaId)
        if (!currentState || currentState.status !== 'paused') {
          clearInterval(interval)
          resolve()
        }
      }, 2000)

      // Allow callers to abort the wait (e.g., when the batch is cancelled)
      if (signal) {
        signal.addEventListener('abort', () => {
          clearInterval(interval)
          this.pauseResolvers.delete(dramaId)
          resolve()
        }, { once: true })
      }
    })
  }
}

// ── Export singleton ───────────────────────────────────────────

export const batchPipelineManager = new BatchPipelineManager()
