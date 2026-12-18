import { db } from '@/lib/db'
import { ToolExecutor } from './shared'

// ============================================================

export const readStoryboardContext: ToolExecutor = async (_params, context) => {
  const [episode, characters, scenes] = await Promise.all([
    db.episode.findUnique({
      where: { id: context.episodeId },
      select: {
        scriptContent: true,
        rawContent: true,
        episodeNumber: true,
        title: true,
      },
    }),
    db.character.findMany({
      where: { dramaId: context.dramaId },
      orderBy: { createdAt: 'asc' },
    }),
    db.scene.findMany({
      where: { dramaId: context.dramaId },
      orderBy: { createdAt: 'asc' },
    }),
  ])

  if (!episode) {
    throw new Error(`Episode ${context.episodeId} not found`)
  }

  return {
    script: episode.scriptContent || episode.rawContent || '',
    episodeNumber: episode.episodeNumber,
    title: episode.title,
    characters: characters.map((c) => ({
      name: c.name,
      gender: c.gender,
      appearance: c.appearance,
    })),
    scenes: scenes.map((s) => ({
      location: s.location,
      timeOfDay: s.timeOfDay,
      description: s.description,
    })),
  }
}

export const saveStoryboards: ToolExecutor = async (params, context) => {
  // ── Append mode ──
  // append=false (default): Delete all existing storyboards for this episode, then create new ones
  // append=true: Just create new ones without deleting (for batched generation)
  const append = params.append === true

  // Defensive parsing: LLMs often pass arrays as JSON strings instead of
  // actual arrays. This is the #1 cause of "无法存入数据库" errors.
  let storyboards = params.storyboards as Array<{
    shotNumber: number
    title?: string
    shotType?: string
    cameraAngle?: string
    cameraMovement?: string
    action?: string
    description?: string
    dialogue?: string
    dialogueChar?: string
    duration?: number
    imagePrompt?: string
    videoPrompt?: string
    atmosphere?: string
  }>

  if (typeof storyboards === 'string') {
    try {
      storyboards = JSON.parse(storyboards)
    } catch {
      throw new Error('storyboards 参数格式错误：无法解析为JSON数组。请直接传入数组，而非JSON字符串。')
    }
  }

  // Also try to handle nested JSON strings (LLM sometimes double-encodes)
  if (typeof storyboards === 'string') {
    try {
      storyboards = JSON.parse(storyboards)
    } catch {
      // Give up
    }
  }

  if (!Array.isArray(storyboards)) {
    throw new Error(
      `storyboards 必须是数组，但收到的是 ${typeof storyboards} 类型。` +
      '请确保直接传入数组对象，例如：{"storyboards": [{"shotNumber": 1, ...}]}'
    )
  }

  if (storyboards.length === 0) {
    throw new Error('storyboards 数组不能为空，至少需要包含一个分镜镜头')
  }

  // Validate and fix each storyboard entry
  const validatedStoryboards = storyboards.map((sb, index) => {
    // shotNumber: must be integer — LLMs sometimes pass floats or strings
    const rawShotNumber = sb.shotNumber
    let shotNumber: number
    if (typeof rawShotNumber === 'number') {
      shotNumber = Math.round(rawShotNumber)
    } else if (typeof rawShotNumber === 'string') {
      shotNumber = Math.round(parseFloat(rawShotNumber))
    } else {
      throw new Error(`分镜 #${index + 1} 的 shotNumber 缺失或格式错误（收到: ${JSON.stringify(rawShotNumber)}）`)
    }
    if (isNaN(shotNumber) || shotNumber < 1) {
      throw new Error(`分镜 #${index + 1} 的 shotNumber 无效（收到: ${JSON.stringify(rawShotNumber)}），必须是正整数`)
    }

    // duration: coerce to float — LLMs sometimes pass strings
    let duration: number = 3.0
    if (sb.duration !== undefined && sb.duration !== null) {
      if (typeof sb.duration === 'number') {
        duration = sb.duration
      } else if (typeof sb.duration === 'string') {
        duration = parseFloat(sb.duration) || 3.0
      }
    }

    return {
      ...sb,
      shotNumber,
      duration,
    }
  })

  const created: Array<{ id: string; shotNumber: number }> = []
  const saveErrors: Array<{ shotNumber: number; error: string }> = []

  try {
    await db.$transaction(
      async (tx) => {
        // Only delete existing storyboards if NOT in append mode
        if (!append) {
          await tx.storyboard.deleteMany({
            where: { episodeId: context.episodeId },
          })
        }

        // Batch-create storyboards with createMany for efficiency
        const storyboardData = validatedStoryboards.map(sb => ({
          episodeId: context.episodeId,
          shotNumber: sb.shotNumber,
          title: sb.title || '',
          shotType: sb.shotType || 'medium',
          cameraAngle: sb.cameraAngle || 'eye-level',
          cameraMovement: sb.cameraMovement || 'static',
          action: sb.action || '',
          description: sb.description || '',
          dialogue: sb.dialogue || null,
          dialogueChar: sb.dialogueChar || null,
          duration: sb.duration,
          imagePrompt: sb.imagePrompt || null,
          videoPrompt: sb.videoPrompt || null,
          atmosphere: sb.atmosphere || null,
          status: 'pending' as const,
        }))

        try {
          await tx.storyboard.createMany({ data: storyboardData })
          // Fetch back the created records to get their IDs
          const savedRecords = await tx.storyboard.findMany({
            where: { episodeId: context.episodeId },
            orderBy: { shotNumber: 'asc' },
          })
          for (const record of savedRecords) {
            created.push({ id: record.id, shotNumber: record.shotNumber })
          }
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : String(err)
          console.error('[save_storyboards] createMany failed:', errMsg)
          // Fallback: try saving ONE BY ONE so partial success is possible
          for (const sb of validatedStoryboards) {
            try {
              const record = await tx.storyboard.create({
                data: {
                  episodeId: context.episodeId,
                  shotNumber: sb.shotNumber,
                  title: sb.title || '',
                  shotType: sb.shotType || 'medium',
                  cameraAngle: sb.cameraAngle || 'eye-level',
                  cameraMovement: sb.cameraMovement || 'static',
                  action: sb.action || '',
                  description: sb.description || '',
                  dialogue: sb.dialogue || null,
                  dialogueChar: sb.dialogueChar || null,
                  duration: sb.duration,
                  imagePrompt: sb.imagePrompt || null,
                  videoPrompt: sb.videoPrompt || null,
                  atmosphere: sb.atmosphere || null,
                  status: 'pending',
                },
              })
              created.push({ id: record.id, shotNumber: record.shotNumber })
            } catch (innerErr) {
              const innerErrMsg = innerErr instanceof Error ? innerErr.message : String(innerErr)
              saveErrors.push({ shotNumber: sb.shotNumber, error: innerErrMsg })
              console.error(`[save_storyboards] Failed to save shot ${sb.shotNumber}:`, innerErrMsg)
            }
          }
        }

        // Only update episode status if at least some storyboards were saved
        if (created.length > 0) {
          await tx.episode.update({
            where: { id: context.episodeId },
            data: { storyboardStatus: 'completed' },
          })
        }
      },
      {
        maxWait: 10000,  // max time to wait for transaction to start (10s)
        timeout: 30000,  // max time for transaction to complete (30s)
      }
    )
  } catch (txError) {
    // Transaction failed entirely (e.g., all creates failed)
    const txErrMsg = txError instanceof Error ? txError.message : String(txError)
    console.error('[save_storyboards] Transaction failed:', txErrMsg)
  }

  // If some saves failed, report them
  if (saveErrors.length > 0 && created.length > 0) {
    return {
      success: true,
      count: created.length,
      totalAttempted: validatedStoryboards.length,
      failedCount: saveErrors.length,
      errors: saveErrors,
      append,
      message: `已保存 ${created.length}/${validatedStoryboards.length} 个分镜镜头（${saveErrors.length}个失败）${append ? ' [追加模式]' : ' [替换模式]'}`,
    }
  }

  if (created.length === 0) {
    throw new Error(`所有分镜保存失败: ${saveErrors.map(e => `镜头${e.shotNumber}: ${e.error}`).join('; ')}`)
  }

  return {
    success: true,
    count: created.length,
    append,
    message: `已保存 ${created.length} 个分镜镜头${append ? ' [追加模式]' : ' [替换模式]'}`,
  }
}

export const updateStoryboard: ToolExecutor = async (params, context) => {
  const shotNumber = params.shotNumber as number
  const updates = params.updates as Record<string, unknown>

  if (!shotNumber || !updates) {
    throw new Error('shotNumber and updates are required')
  }

  const storyboard = await db.storyboard.findFirst({
    where: {
      episodeId: context.episodeId,
      shotNumber,
    },
  })

  if (!storyboard) {
    throw new Error(`Storyboard shot ${shotNumber} not found`)
  }

  // Only allow updating specific fields
  const allowedFields = [
    'title',
    'shotType',
    'cameraAngle',
    'cameraMovement',
    'action',
    'description',
    'dialogue',
    'dialogueChar',
    'duration',
    'imagePrompt',
    'videoPrompt',
    'atmosphere',
  ]
  const filteredUpdates: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(updates)) {
    if (allowedFields.includes(key)) {
      filteredUpdates[key] = value
    }
  }

  await db.storyboard.update({
    where: { id: storyboard.id },
    data: filteredUpdates,
  })

  return {
    success: true,
    message: `镜头 ${shotNumber} 已更新`,
    updatedFields: Object.keys(filteredUpdates),
  }
}

// ============================================================
// Voice Assigner Tools
// Uses the shared voice catalog from @/lib/voice-catalog
