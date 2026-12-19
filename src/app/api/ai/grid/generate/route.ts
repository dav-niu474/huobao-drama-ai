// ============================================================
// Grid Image Generation API Route — POST /api/ai/grid/generate
// Generates a grid image (multiple storyboard frames in a
// single image) using the existing image adapter system.
// Creates an ImageGeneration record with frameType: 'grid'
// for tracking purposes.
// ============================================================

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth-helpers'
import { aiClient, userIdContext, generationContext, getGenerationProvider } from '@/lib/ai-config'
import { db } from '@/lib/db'
import {
  calculateGridResolution,
  getGridSizeString,
  validateGridDimensions,
} from '@/lib/grid'
import { getImageAdapter } from '@/lib/adapters/image'
import { saveMediaFile } from '@/lib/file-storage'
import { friendlyUpstreamError } from '@/lib/ai-config/retry'
import { buildImagePrompt } from '@/lib/image-generation'
import { collectCitedStoryboardReferences, buildConsistencyPrompt } from '@/lib/reference-collector'
import { parseIdList } from '@/lib/storyboard-asset-refs'

// POST /api/ai/grid/generate — Generate a grid image
export async function POST(request: NextRequest) {
  try {
    const auth = await requireAuth()
    if (auth.error) return auth.error
    return await userIdContext.run(auth.userId, async () => {

    const body = await request.json()
    const {
      episodeId,
      dramaId,
      prompt,
      rows,
      cols,
      imageConfigId,
      cellPrompts,
      shotIds,
      gridMode,
    } = body as {
      episodeId?: string
      dramaId?: string
      prompt: string
      rows: number
      cols: number
      imageConfigId?: string
      cellPrompts?: string[]
      shotIds?: string[]
      gridMode?: string
    }
    generationContext.enterWith({ episodeId, dramaId })

    // Validate required fields
    if (!prompt) {
      return NextResponse.json(
        { error: 'prompt is required' },
        { status: 400 }
      )
    }

    if (!rows || !cols) {
      return NextResponse.json(
        { error: 'rows and cols are required' },
        { status: 400 }
      )
    }

    // Validate grid dimensions
    const dimValidation = validateGridDimensions(rows, cols)
    if (!dimValidation.valid) {
      return NextResponse.json(
        { error: dimValidation.error },
        { status: 400 }
      )
    }

    // Calculate grid resolution
    const { width, height } = calculateGridResolution(rows, cols)
    const size = getGridSizeString(rows, cols)
    let projectStyle = ''
    if (dramaId) {
      const drama = await db.drama.findUnique({ where: { id: dramaId }, select: { styleTemplate: true } })
      projectStyle = drama?.styleTemplate || ''
    } else if (episodeId) {
      const episode = await db.episode.findUnique({ where: { id: episodeId }, select: { drama: { select: { styleTemplate: true } } } })
      projectStyle = episode?.drama.styleTemplate || ''
    }
    // 宫格消费各镜引用并集：锚点文本注入提示词、锚点图作参考输入；无引用保持原行为。
    // 仍只生成 1 张宫格图，成本张数不变。
    let citedReferenceImages: string[] = []
    let effectivePrompt = prompt
    if (shotIds?.length) {
      const shots = await (db.storyboard.findMany as any)({
        where: { id: { in: shotIds } },
        select: { characterIds: true, sceneId: true, propIds: true, episode: { select: { dramaId: true } } },
      })
      const citedDramaId = dramaId || shots[0]?.episode?.dramaId
      const characterIds: string[] = Array.from(new Set(shots.flatMap((sb: any) => parseIdList(sb.characterIds))))
      const sceneIds: string[] = Array.from(new Set(shots.map((sb: any) => sb.sceneId as string | null).filter((id: string | null): id is string => Boolean(id))))
      const propIds: string[] = Array.from(new Set(shots.flatMap((sb: any) => parseIdList(sb.propIds))))
      if (citedDramaId && (characterIds.length || sceneIds.length || propIds.length)) {
        const refs = await collectCitedStoryboardReferences({ dramaId: citedDramaId, characterIds, sceneIds, propIds })
        citedReferenceImages = refs.allImageUrls
        effectivePrompt = buildConsistencyPrompt(prompt, refs, projectStyle)
      }
    }
    const gridPrompt = buildImagePrompt({ purpose: 'storyboard', editablePrompt: effectivePrompt, projectStyle: projectStyle || undefined })

    // Create ImageGeneration record for tracking
    const imageGeneration = await db.imageGeneration.create({
      data: {
        dramaId: dramaId || null,
        userId: auth.userId,
        prompt: gridPrompt,
        model: '',
        provider: '',
        size,
        frameType: 'grid',
        referenceImages:
          cellPrompts || shotIds
            ? JSON.stringify({
                cellPrompts: cellPrompts || [],
                shotIds: shotIds || [],
                gridMode: gridMode || 'first_frame',
                rows,
                cols,
              })
            : null,
        status: 'processing',
      },
    })

    // Generate the grid image using the image adapter system
    try {
      const provider = await getGenerationProvider('image', auth.userId)
      if (!provider) {
        await db.imageGeneration.update({
          where: { id: imageGeneration.id },
          data: {
            status: 'failed',
            errorMsg: '未配置图片生成供应商',
          },
        })
        return NextResponse.json(
          { error: '未配置图片生成供应商。请在设置中配置 API Key。' },
          { status: 400 }
        )
      }

      // Update ImageGeneration with provider info
      await db.imageGeneration.update({
        where: { id: imageGeneration.id },
        data: {
          model: provider.model,
          provider: provider.provider,
        },
      })

      // Use the adapter to generate the image
      const adapter = getImageAdapter(provider.provider)
      const config = {
        baseUrl: provider.baseUrl,
        apiKey: provider.apiKey,
        model: provider.model,
      }

      // Build the generation request
      const req = adapter.buildGenerateRequest(config, {
        prompt: gridPrompt,
        size,
        referenceImages: citedReferenceImages.length ? citedReferenceImages : undefined,
        negativePrompt:
          'blurry, low quality, distorted, watermark, text overlay, grid lines broken, misaligned cells',
      })

      const res = await fetch(req.url, {
        method: req.method,
        headers: req.headers,
        body: JSON.stringify(req.body),
        signal: AbortSignal.timeout(120_000),
      })

      if (!res.ok) {
        const text = await res.text().catch(() => 'Unknown error')
        const errorMsg = friendlyUpstreamError(res.status, text)
        await db.imageGeneration.update({
          where: { id: imageGeneration.id },
          data: { status: 'failed', errorMsg },
        })
        return NextResponse.json({ error: errorMsg }, { status: 500 })
      }

      const result = await res.json()
      const parsed = adapter.parseGenerateResponse(result)

      // Handle async response
      if (parsed.isAsync && parsed.taskId) {
        await db.imageGeneration.update({
          where: { id: imageGeneration.id },
          data: {
            taskId: parsed.taskId,
          },
        })

        return NextResponse.json({
          status: 'processing',
          taskId: parsed.taskId,
          imageGenerationId: imageGeneration.id,
          size,
          rows,
          cols,
          message: '宫格图生成中，请使用 /api/ai/grid/status 查询进度',
        })
      }

      // Handle sync response with URL
      if (!parsed.isAsync && parsed.imageUrl) {
        // Download the image and save to file storage
        const imgRes = await fetch(parsed.imageUrl, { signal: AbortSignal.timeout(120_000) })
        const buffer = Buffer.from(await imgRes.arrayBuffer())
        const saveResult = await saveMediaFile(buffer, {
          mimeType: 'image/png',
          category: 'grid',
          dramaId: dramaId || undefined,
          filename: `grid_${imageGeneration.id}`,
        })
        const imageUrl = saveResult.url

        await db.imageGeneration.update({
          where: { id: imageGeneration.id },
          data: {
            imageUrl,
            status: 'completed',
          },
        })

        return NextResponse.json({
          imageUrl,
          imageGenerationId: imageGeneration.id,
          size,
          rows,
          cols,
        })
      }

      // Handle sync response with base64
      if (!parsed.isAsync && parsed.imageBase64) {
        const saveResult = await saveMediaFile(parsed.imageBase64, {
          mimeType: 'image/png',
          category: 'grid',
          dramaId: dramaId || undefined,
          filename: `grid_${imageGeneration.id}`,
        })
        const imageUrl = saveResult.url

        await db.imageGeneration.update({
          where: { id: imageGeneration.id },
          data: {
            imageUrl,
            status: 'completed',
          },
        })

        return NextResponse.json({
          imageUrl,
          imageGenerationId: imageGeneration.id,
          size,
          rows,
          cols,
        })
      }

      // No image data returned
      await db.imageGeneration.update({
        where: { id: imageGeneration.id },
        data: {
          status: 'failed',
          errorMsg: '图片生成返回数据为空',
        },
      })

      return NextResponse.json(
        { error: '图片生成返回数据为空' },
        { status: 500 }
      )
    } catch (error: unknown) {
      // Handle async task error
      if (
        error instanceof Error &&
        error.name === 'AsyncTaskError' &&
        error.message.startsWith('ASYNC_TASK:')
      ) {
        const taskId = error.message.replace('ASYNC_TASK:', '')
        await db.imageGeneration.update({
          where: { id: imageGeneration.id },
          data: { taskId },
        })

        return NextResponse.json({
          status: 'processing',
          taskId,
          imageGenerationId: imageGeneration.id,
          size,
          rows,
          cols,
          message: '宫格图生成中，请使用 /api/ai/grid/status 查询进度',
        })
      }

      throw error
    }
    })
  } catch (error) {
    console.error('Failed to generate grid image:', error)
    const message = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')
      ? '图片生成请求超时（120 秒），请稍后重试'
      : error instanceof Error ? error.message : String(error)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
