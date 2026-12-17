import { db } from '@/lib/db'
import { AsyncTaskError, userIdContext } from './shared'
import { getActiveProviderForUser } from './providers'
import { withAiRetry, withGenerationSubmitRetry, friendlyUpstreamError } from './retry'

export const videoMethods = {
  async generateVideo(
    storyboardId: string,
    prompt: string,
    firstFrameUrl?: string
  ): Promise<void> {
    const provider = await getActiveProviderForUser('video', userIdContext.getStore())
    if (!provider) {
      throw new Error('未配置视频生成供应商。请在设置中配置 API Key。')
    }

    // z-ai-sdk: use z-ai-web-dev-sdk for video generation (async task)
    if (provider.provider === 'z-ai-sdk') {
      try {
        const { default: ZAI } = await import('z-ai-web-dev-sdk')
        const zai = await ZAI.create()

        // Submit video generation task（提交阶段接入重试；任务已创建后不再重试提交，避免重复扣费）
        const videoResponse = await withGenerationSubmitRetry(
          () =>
            zai.video.generations.create({
              model: provider.model,
              prompt: prompt,
              ...(firstFrameUrl ? { image_url: firstFrameUrl } : {}),
              quality: 'quality',
              with_audio: false,
              watermark_enabled: false,
            }),
        )

        // Video generation is async — get the task ID
        const taskId = videoResponse.id
        if (!taskId) {
          throw new Error('Z.ai 视频生成未返回任务 ID')
        }

        // Poll for result (max 5 minutes, 10s interval)
        let videoUrl = ''
        for (let i = 0; i < 30; i++) {
          await new Promise((r) => setTimeout(r, 10_000))
          // 单次查询接入重试：查询瞬态失败不应中止整个已提交的生成任务
          const result = await withAiRetry(
            () => zai.async.result.query(taskId),
            'generateVideo(z-ai-sdk poll)'
          )

          if (result.task_status === 'SUCCESS') {
            // Get video URL from response
            videoUrl = result.video_result?.[0]?.url || result.video_url || result.url || ''
            if (!videoUrl) {
              throw new Error('Z.ai 视频生成完成但未返回视频 URL')
            }
            break
          }
          if (result.task_status === 'FAIL') {
            throw new Error('Z.ai 视频生成失败')
          }
          // PROCESSING — continue polling
        }

        if (!videoUrl) {
          throw new Error('Z.ai 视频生成超时（5 分钟）')
        }

        // Download video and save to file storage
        const videoRes = await fetch(videoUrl)
        const videoBuf = Buffer.from(await videoRes.arrayBuffer())
        const { saveMediaFile } = await import('@/lib/file-storage')
        const saveResult = await saveMediaFile(videoBuf, {
          mimeType: 'video/mp4',
          category: 'videos',
          dramaId: (await db.storyboard.findUnique({ where: { id: storyboardId }, select: { episode: { select: { dramaId: true } } } }))?.episode?.dramaId,
        })

        await db.storyboard.update({
          where: { id: storyboardId },
          data: { videoUrl: saveResult.url, status: 'completed' },
        })
        return
      } catch (err: any) {
        await db.storyboard.update({
          where: { id: storyboardId },
          data: { status: 'failed' },
        })
        console.error('[z-ai-sdk] video generation failed:', err.message)
        throw new Error(`Z.ai 视频生成失败: ${err.message}`)
      }
    }

    // Update status
    await db.storyboard.update({
      where: { id: storyboardId },
      data: { status: 'processing' },
    })

    try {
      let videoUrl = ''

      // All providers use the adapter pattern
      const { getVideoAdapter } = await import('@/lib/adapters/video')
      const adapter = getVideoAdapter(provider.provider)
      const config = { baseUrl: provider.baseUrl, apiKey: provider.apiKey, model: provider.model }

      const req = adapter.buildGenerateRequest(config, { prompt, firstFrameUrl, duration: 5 })
      // 提交请求 + 解析响应整体接入重试（此阶段尚未开始轮询，重试不会重复提交任务；
      // AsyncTaskError 不命中瞬态规则，不会重复提交）
      const parsed = await withGenerationSubmitRetry(async () => {
        const res = await fetch(req.url, { method: req.method, headers: req.headers, body: JSON.stringify(req.body) })

        if (!res.ok) {
          const text = await res.text().catch(() => 'Unknown error')
          throw new Error(friendlyUpstreamError(res.status, text))
        }

        const result = await res.json()
        return adapter.parseGenerateResponse(result)
      })

      if (parsed.videoUrl) {
        videoUrl = parsed.videoUrl
      } else if (parsed.isAsync && parsed.taskId) {
        // For Vercel compatibility, return taskId for client-side polling
        // Save taskId to storyboard so client can poll
        await db.storyboard.update({
          where: { id: storyboardId },
          data: { status: 'processing' },
        })
        throw new AsyncTaskError(parsed.taskId)
      }

      await db.storyboard.update({
        where: { id: storyboardId },
        data: { videoUrl, status: 'completed' },
      })
    } catch (error) {
      await db.storyboard.update({
        where: { id: storyboardId },
        data: { status: 'failed' },
      })
      throw error
    }
  },

  async _pollVideoTask(
    adapter: import('@/lib/adapters/types').VideoProviderAdapter,
    config: { baseUrl: string; apiKey: string; model: string },
    taskId: string,
    maxPolls = 36,
    interval = 10000
  ): Promise<string> {
    const pollReq = adapter.buildPollRequest(config, taskId)
    if (!pollReq) {
      throw new Error('该供应商不支持轮询查询，请使用Webhook模式')
    }

    for (let i = 0; i < maxPolls; i++) {
      await new Promise((r) => setTimeout(r, interval))
      const pollRes = await fetch(pollReq.url, { method: pollReq.method, headers: pollReq.headers })
      const pollData = await pollRes.json()
      const pollParsed = adapter.parsePollResponse(pollData)

      if (pollParsed.status === 'completed') {
        if (pollParsed.videoUrl) return pollParsed.videoUrl
        throw new Error('视频生成完成但未返回视频URL')
      }
      if (pollParsed.status === 'failed') {
        throw new Error(pollParsed.error || '视频生成失败')
      }
    }
    throw new Error('视频生成超时')
}

}
