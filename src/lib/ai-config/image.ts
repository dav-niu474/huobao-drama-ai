import { AsyncTaskError, fetchReferenceImagesAsBase64, userIdContext } from './shared'
import { getGenerationProvider } from './providers'
import { withAiRetry, withGenerationSubmitRetry, friendlyUpstreamError } from './retry'

const IMAGE_REQUEST_TIMEOUT_MS = 120_000

async function fetchImageRequest(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(IMAGE_REQUEST_TIMEOUT_MS) })
  } catch (error) {
    if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      throw new Error('图片生成请求超时（120 秒），请稍后重试')
    }
    throw error
  }
}

export const imageMethods = {
  async generateImage(
    prompt: string,
    negativePrompt?: string,
    options?: { width?: number; height?: number; size?: string; referenceImages?: string[]; quality?: 'standard' | 'high' }
  ): Promise<string> {
    const provider = await getGenerationProvider('image', userIdContext.getStore())
    if (!provider) {
      throw new Error('未配置图片生成供应商。请在设置中配置 API Key。')
    }

    const dimensionsSize = options?.width && options?.height
      ? `${options.width}x${options.height}`
      : undefined
    const requestedSize = options?.size ?? dimensionsSize ?? '1024x1024'

    // z-ai-sdk: use z-ai-web-dev-sdk for image generation (no API key required)
    if (provider.provider === 'z-ai-sdk') {
      try {
        const { default: ZAI } = await import('z-ai-web-dev-sdk')
        const zai = await ZAI.create()
        const allowedSizes = ['1024x1024', '768x1344', '864x1152', '1344x768', '1152x864', '1440x720', '720x1440'] as const
        type AllowedSize = typeof allowedSizes[number]
        const size: AllowedSize = (allowedSizes as readonly string[]).includes(requestedSize)
          ? (requestedSize as AllowedSize)
          : '1024x1024'
        const result = await withAiRetry(
          () =>
            zai.images.generations.create({
              model: provider.model,
              prompt: prompt,
              size,
            }),
          'generateImage(z-ai-sdk)'
        )
        // SDK converts URLs to base64 — data[0].base64 contains the PNG data
        const imageBase64 = result.data?.[0]?.base64
        if (!imageBase64) {
          // Fallback: check if url field exists (older SDK versions)
          const imageUrl = (result.data?.[0] as Record<string, unknown>)?.url as string | undefined
          if (imageUrl) {
            // Fetch and convert to base64
            const imgRes = await fetchImageRequest(imageUrl)
            const imgBuf = Buffer.from(await imgRes.arrayBuffer())
            return imgBuf.toString('base64')
          }
          throw new Error('Z.ai 图片生成返回空结果')
        }
        return imageBase64
      } catch (err: any) {
        console.error('[z-ai-sdk] image generation failed:', err.message)
        throw new Error(`Z.ai 图片生成失败: ${err.message}`)
      }
    }

    // All providers use the adapter pattern
    const { getImageAdapter } = await import('@/lib/adapters/image')
    const adapter = getImageAdapter(provider.provider)
    const config = { baseUrl: provider.baseUrl, apiKey: provider.apiKey, model: provider.model }
    const size = requestedSize

    // Pre-fetch reference images as base64 for providers that need inline data (e.g., Gemini)
    let referenceImagesData: Array<{ base64: string; mimeType: string }> | undefined
    if (options?.referenceImages?.length && provider.provider === 'gemini') {
      referenceImagesData = await fetchReferenceImagesAsBase64(options.referenceImages)
    }
    const isGptImage = provider.model.toLowerCase().startsWith('gpt-image') && !!adapter.buildEditRequest
    if (options?.referenceImages?.length && isGptImage) {
      referenceImagesData = await fetchReferenceImagesAsBase64(options.referenceImages)
    }

    const req = isGptImage && referenceImagesData?.length && adapter.buildEditRequest
      ? adapter.buildEditRequest(config, { prompt, size, referenceImagesData })
      : adapter.buildGenerateRequest(config, {
        prompt,
        size,
        negativePrompt,
        // A GPT Image model cannot accept a URL-valued `image` field on generations.
        // If an edit reference could not be fetched, fall back to prompt anchors.
        referenceImages: isGptImage ? undefined : options?.referenceImages,
        referenceImagesData,
        quality: options?.quality,
      })
    // 提交请求 + 解析响应整体接入重试（429/5xx/网络抖动自动退避重试；
    // AsyncTaskError 的报错文案不命中瞬态规则，不会被重复提交）
    const parsed = await withGenerationSubmitRetry(async () => {
      const res = await fetchImageRequest(req.url, {
        method: req.method,
        headers: req.headers,
        body: req.body instanceof FormData ? req.body : JSON.stringify(req.body),
      })

      if (!res.ok) {
        const text = await res.text().catch(() => 'Unknown error')
        throw new Error(friendlyUpstreamError(res.status, text))
      }

      const result = await res.json()
      return adapter.parseGenerateResponse(result)
    })

    // Sync response with URL
    if (!parsed.isAsync && parsed.imageUrl) {
      const imgRes = await fetchImageRequest(parsed.imageUrl)
      const buffer = Buffer.from(await imgRes.arrayBuffer())
      return buffer.toString('base64')
    }

    // Sync response with base64
    if (!parsed.isAsync && parsed.imageBase64) {
      return parsed.imageBase64
    }

    // Async response — return taskId for client-side polling
    // For Vercel compatibility, return immediately with taskId
    // Client will poll /api/ai/poll-status for results
    if (parsed.isAsync && parsed.taskId) {
      throw new AsyncTaskError(parsed.taskId)
    }

    throw new Error('图片生成返回数据为空')
  },

  async _pollImageTask(
    adapter: import('@/lib/adapters/types').ImageProviderAdapter,
    config: { baseUrl: string; apiKey: string; model: string },
    taskId: string,
    maxPolls = 24,
    interval = 5000
  ): Promise<string> {
    const pollReq = adapter.buildPollRequest(config, taskId)
    if (!pollReq) {
      throw new Error('该供应商不支持轮询查询，请使用Webhook模式')
    }

    for (let i = 0; i < maxPolls; i++) {
      await new Promise((r) => setTimeout(r, interval))
      const pollRes = await fetchImageRequest(pollReq.url, { method: pollReq.method, headers: pollReq.headers })
      const pollData = await pollRes.json()
      const pollParsed = adapter.parsePollResponse(pollData)

      if (pollParsed.status === 'completed') {
        if (pollParsed.imageUrl) {
          const imgRes = await fetchImageRequest(pollParsed.imageUrl)
          const buffer = Buffer.from(await imgRes.arrayBuffer())
          return buffer.toString('base64')
        }
        if (pollParsed.imageBase64) return pollParsed.imageBase64
        throw new Error('图片生成完成但未返回图片数据')
      }
      if (pollParsed.status === 'failed') {
        throw new Error(pollParsed.error || '图片生成失败')
      }
    }
    throw new Error('图片生成超时')
  },

  async generateCharacterPortrait(
    description: string,
    style?: string,
    characterName?: string,
    personality?: string,
    referenceImages?: string[]
  ): Promise<string> {
    // Production-quality character portrait prompt with 6+ dimensions
    // Based on grid_prompt_generator SKILL methodology
    const styleTag = style || 'cinematic'
    const personalityExpression = personality
      ? `expressing ${personality} personality,`
      : ''

    const portraitPrompt = [
      `Professional cinematic character portrait, ${styleTag} aesthetic,`,
      characterName ? `${characterName} —` : '',
      description,
      personalityExpression,
      'dramatic Rembrandt lighting with rim light accent,',
      'rule of thirds composition, centered framing,',
      'shot on ARRI ALEXA 65, f/1.4 aperture, shallow depth of field,',
      'ultra-high detail skin texture, 8K resolution, film grain texture,',
      'character concept art, consistent art style',
    ]
      .filter(Boolean)
      .join(' ')

    const negativePrompt =
      'blurry, low quality, distorted face, extra limbs, deformed, watermark, text, signature, cartoon, anime'

    return this.generateImage(portraitPrompt, negativePrompt, {
      width: 1024,
      height: 1024,
      referenceImages,
    })
  },

  async generateStoryboardFrame(
    description: string,
    atmosphere?: string,
    shotType?: string,
    cameraAngle?: string,
    style?: string,
    referenceImages?: string[]
  ): Promise<string> {
    // Production-quality storyboard frame prompt with 6+ dimensions
    const styleTag = style || 'cinematic'
    const atmosphereTag = atmosphere || 'dramatic'
    const shotTag = shotType || 'medium shot'
    const angleTag = cameraAngle || 'eye-level'

    const framePrompt = [
      `Cinematic film still, ${styleTag} visual style,`,
      description,
      `${atmosphereTag} atmosphere,`,
      `${shotTag}, ${angleTag} angle,`,
      'professional cinematography, shallow depth of field,',
      'shot on RED V-RAPTOR, anamorphic lens,',
      'professional color grading, warm tones,',
      '8K, photorealistic, film grain',
    ]
      .filter(Boolean)
      .join(' ')

    const negativePrompt =
      'blurry, low quality, amateur, cartoon, anime, watermark, text overlay, signature'

    return this.generateImage(framePrompt, negativePrompt, {
      width: 1344,
      height: 768,
      referenceImages,
    })
  },

  async generateSceneImage(
    location: string,
    timeOfDay?: string,
    style?: string,
    weather?: string,
    referenceImages?: string[]
  ): Promise<string> {
    // Production-quality scene/establishing shot prompt with 6+ dimensions
    const styleTag = style || 'cinematic'
    const timeTag = timeOfDay || 'day'
    const weatherTag = weather || ''

    // Map time of day to lighting
    const lightingMap: Record<string, string> = {
      morning: 'soft warm golden light, sunrise glow',
      day: 'bright natural daylight, clear sky',
      afternoon: 'warm afternoon sunlight, long shadows',
      dusk: 'golden hour warm amber tones, sunset glow',
      night: 'cool blue moonlight, dark atmosphere',
      evening: 'warm indoor lighting, soft ambient glow',
    }
    const lighting = lightingMap[timeTag.toLowerCase()] || 'natural lighting'

    const scenePrompt = [
      `Establishing shot, ${styleTag} cinematography,`,
      `${location},`,
      `${lighting},`,
      weatherTag ? `${weatherTag},` : '',
      'no characters, no people, no figures,',
      'wide angle lens, deep depth of field,',
      'professional film production quality,',
      'rich atmospheric details, environmental storytelling,',
      '8K, photorealistic, consistent art style',
    ]
      .filter(Boolean)
      .join(' ')

    const negativePrompt =
      'blurry, low quality, amateur, people, figures, characters, watermark, text overlay, signature'

    return this.generateImage(scenePrompt, negativePrompt, {
      width: 1344,
      height: 768,
      referenceImages,
    })
}

}
