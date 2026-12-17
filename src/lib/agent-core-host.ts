import { db } from '@/lib/db'
import {
  ClaudeAgentEngine,
  createDomainMcpServer,
  findAgentById,
  TOOL_NAMES,
  assetSchema,
  type AgentEvent,
  type EstimateCostInput,
  type PartialToolHandlers,
} from '@starstage/agent-core'
import {
  CapabilityRegistry,
  type ProviderRecord,
} from '@starstage/agent-core/providers'
import { getActiveProviderForUser, userIdContext } from '@/lib/ai-config'
import { getImageAdapter } from '@/lib/adapters/image'
import { getVideoAdapter } from '@/lib/adapters/video'
import { getTTSAdapter } from '@/lib/adapters/tts'

export interface HostToolHandlerOptions {
  userId: string
  dramaId?: string
  episodeId?: string
}

const providerRegistry = new CapabilityRegistry()
const MCP_SERVER_NAME = 'starstage-agent-core'

function parseJson<T>(value: unknown, fallback: T): T {
  if (typeof value !== 'string') return (value as T) ?? fallback
  try { return JSON.parse(value) as T } catch { return fallback }
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined
}

function firstReferenceImage(value: unknown): string | undefined {
  const values = parseJson<unknown[]>(value, [])
  return values.find((item): item is string => typeof item === 'string' && item.length > 0)
}

function toolError(message: string): Error {
  return new Error(message)
}

/**
 * Return a set of domain tool handlers bound to the current user and project.
 * The handlers do all authorization before reading project data.
 */
export function createHostToolHandlers({ userId, dramaId: contextDramaId, episodeId: contextEpisodeId }: HostToolHandlerOptions): PartialToolHandlers {
  if (!userId) throw toolError('缺少用户身份')

  async function assertDramaAccess(id: string, embeddedDrama?: any) {
    const embeddedMember = embeddedDrama?.members?.some((item: any) => item.userId === userId && item.status !== 'removed')
    if (embeddedDrama && (embeddedDrama.userId === userId || embeddedMember)) return embeddedDrama

    const dramaApi = (db as any).drama
    if (!dramaApi) throw toolError('无权限访问此剧集')
    const where = {
      id,
      OR: [
        { userId },
        { members: { some: { userId, status: 'active' } } },
      ],
    }
    let drama = typeof dramaApi.findFirst === 'function'
      ? await dramaApi.findFirst({ where })
      : undefined
    // This fallback keeps the host easy to unit test with a minimal Prisma mock.
    if (drama === undefined && typeof dramaApi.findUnique === 'function') {
      drama = await dramaApi.findUnique({ where: { id }, include: { members: true } })
      const member = drama?.members?.some((item: any) => item.userId === userId && item.status !== 'removed')
      if (drama && drama.userId !== userId && !member) drama = null
    }
    if (!drama) throw toolError('无权限访问此剧集')
    return drama
  }

  async function loadEpisode(id: string) {
    if (!id) throw toolError('分集不存在')
    const episodeApi = db.episode as any
    const episode = await episodeApi.findUnique({
      where: { id },
      include: { drama: { include: { members: true } } },
    })
    if (!episode) throw toolError('分集不存在')
    await assertDramaAccess(episode.dramaId, episode.drama)
    if (episode.dramaId !== (contextDramaId ?? episode.dramaId)) {
      throw toolError('分集不属于当前剧集')
    }
    return episode
  }

  async function resolveDramaId(requestedDramaId?: string, requestedEpisodeId?: string): Promise<string | undefined> {
    const requestedEpisode = requestedEpisodeId ?? contextEpisodeId
    if (requestedEpisode) {
      const episode = await loadEpisode(requestedEpisode)
      if (requestedDramaId && episode.dramaId !== requestedDramaId) throw toolError('分集不属于当前剧集')
      return episode.dramaId
    }
    const id = requestedDramaId ?? contextDramaId
    if (id) {
      await assertDramaAccess(id)
      return id
    }
    return undefined
  }

  const handlers: PartialToolHandlers = {
    generate_image: async (input) => {
      try {
        const drama = await resolveDramaId(asString(input.dramaId), asString(input.episodeId))
        const result = await userIdContext.run(userId, async () => {
          const provider = await getActiveProviderForUser('image', userId)
          if (!provider) throw toolError('未配置图片生成供应商，请先在设置中配置。')
          const adapter = getImageAdapter(provider.provider)
          const config = { baseUrl: provider.baseUrl, apiKey: provider.apiKey, model: input.model ?? provider.model }
          const req = adapter.buildGenerateRequest(config, {
            prompt: input.prompt, negativePrompt: input.negativePrompt,
            size: input.size, referenceImages: input.referenceImages,
          })
          const response = await fetch(req.url, { method: req.method, headers: req.headers, body: JSON.stringify(req.body) })
          if (!response.ok) throw new Error(`图片生成失败：${response.status}`)
          const parsed = adapter.parseGenerateResponse(await response.json())
          if (parsed.isAsync && parsed.taskId) return { taskId: parsed.taskId, status: 'processing' as const, provider: provider.provider, model: config.model }
          if (parsed.imageUrl) return { imageUrl: parsed.imageUrl, url: parsed.imageUrl, status: 'completed' as const, provider: provider.provider, model: config.model }
          if (parsed.imageBase64) return { imageBase64: parsed.imageBase64, status: 'completed' as const, provider: provider.provider, model: config.model }
          throw new Error('图片生成未返回图片或任务标识')
        })
        void drama
        return result
      } catch (error) { return { error: error instanceof Error ? error.message : '图片生成失败' } }
    },

    generate_video: async (input) => {
      try {
        await resolveDramaId(asString(input.dramaId), asString(input.episodeId))
        return await userIdContext.run(userId, async () => {
          const provider = await getActiveProviderForUser('video', userId)
          if (!provider) throw toolError('未配置视频生成供应商，请先在设置中配置。')
          const adapter = getVideoAdapter(provider.provider)
          const config = { baseUrl: provider.baseUrl, apiKey: provider.apiKey, model: input.model ?? provider.model }
          const req = adapter.buildGenerateRequest(config, { prompt: input.prompt, firstFrameUrl: input.firstFrameUrl, duration: input.duration })
          const response = await fetch(req.url, { method: req.method, headers: req.headers, body: JSON.stringify(req.body) })
          if (!response.ok) throw new Error(`视频生成失败：${response.status}`)
          const parsed = adapter.parseGenerateResponse(await response.json())
          if (parsed.isAsync && parsed.taskId) return { taskId: parsed.taskId, status: 'processing' as const, provider: provider.provider, model: config.model }
          if (parsed.videoUrl) return { videoUrl: parsed.videoUrl, url: parsed.videoUrl, status: 'completed' as const, provider: provider.provider, model: config.model }
          throw new Error('视频生成未返回视频或任务标识')
        })
      } catch (error) { return { error: error instanceof Error ? error.message : '视频生成失败' } }
    },

    generate_tts: async (input) => {
      try {
        await resolveDramaId(asString(input.dramaId), asString(input.episodeId))
        return await userIdContext.run(userId, async () => {
          const provider = await getActiveProviderForUser('tts', userId)
          if (!provider) throw toolError('未配置语音合成供应商，请先在设置中配置。')
          const adapter = getTTSAdapter(provider.provider)
          const config = { baseUrl: provider.baseUrl, apiKey: provider.apiKey, model: input.model ?? provider.model }
          const req = adapter.buildGenerateRequest(config, { text: input.text, voiceId: input.voiceId, speed: input.speed, voiceStyle: input.voiceStyle })
          const response = await fetch(req.url, { method: req.method, headers: req.headers, body: JSON.stringify(req.body) })
          if (!response.ok) throw new Error(`语音合成失败：${response.status}`)
          const contentType = response.headers.get('content-type') ?? ''
          let audioBase64: string | undefined
          let format: string = input.format ?? 'mp3'
          if (contentType.includes('application/json')) {
            const parsed = adapter.parseResponse(await response.json())
            audioBase64 = parsed.audioBase64 ?? (parsed.audioHex ? Buffer.from(parsed.audioHex, 'hex').toString('base64') : undefined)
            format = parsed.format ?? format
          } else audioBase64 = Buffer.from(await response.arrayBuffer()).toString('base64')
          if (!audioBase64) throw new Error('语音合成未返回音频')
          return { audioBase64, format, status: 'completed' as const, provider: provider.provider, model: config.model }
        })
      } catch (error) { return { error: error instanceof Error ? error.message : '语音合成失败' } }
    },

    read_script: async (input) => {
      const id = input.episodeId ?? contextEpisodeId
      if (!id) throw toolError('read_script 需要 episodeId')
      const episode = await loadEpisode(id)
      const content = episode.scriptContent ?? episode.rawContent ?? ''
      return {
        episodeId: episode.id,
        episodeNumber: episode.episodeNumber,
        title: episode.title,
        content,
        script: episode.scriptContent ?? undefined,
        scriptContent: episode.scriptContent ?? undefined,
        rawContent: episode.rawContent ?? undefined,
        metadata: {
          dramaId: episode.dramaId,
          scriptStatus: episode.scriptStatus,
          status: episode.status,
        },
      }
    },

    query_assets: async (input) => {
      const requestedType = input.type ?? input.assetType ?? 'all'
      const needsDrama = requestedType === 'all' || requestedType === 'character' || requestedType === 'scene'
        || !['prop', 'shot', 'image', 'video', 'audio'].includes(requestedType)
      const scopeDramaId = needsDrama
        ? await resolveDramaId(asString(input.dramaId), asString(input.episodeId))
        : await resolveDramaId(asString(input.dramaId), asString(input.episodeId))
      if (needsDrama && !scopeDramaId) throw toolError('query_assets 需要 dramaId 或 episodeId')

      const [characters, scenes, actors] = await Promise.all([
        requestedType === 'scene' || requestedType === 'prop' || requestedType === 'shot' || requestedType === 'image' || requestedType === 'video' || requestedType === 'audio'
          ? Promise.resolve([])
          : (db.character as any).findMany({ where: { dramaId: scopeDramaId } }),
        requestedType === 'character' || requestedType === 'prop' || requestedType === 'shot' || requestedType === 'image' || requestedType === 'video' || requestedType === 'audio'
          ? Promise.resolve([])
          : (db.scene as any).findMany({ where: { dramaId: scopeDramaId } }),
        requestedType === 'all'
          ? (db.actor as any).findMany({ where: { userId } })
          : Promise.resolve([]),
      ])

      const assets = [
        ...(characters as any[]).map((character) => assetSchema.parse({
          id: character.id,
          type: 'character',
          name: character.name,
          label: character.name,
          url: character.imageUrl ?? undefined,
          thumbnailUrl: character.imageUrl ?? undefined,
          prompt: character.imagePrompt ?? undefined,
          metadata: {
            role: character.role,
            gender: character.gender,
            age: character.age,
            appearance: character.appearance,
            personality: character.personality,
            voiceStyle: character.voiceStyle,
          },
        })),
        ...(scenes as any[]).map((scene) => assetSchema.parse({
          id: scene.id,
          type: 'scene',
          name: scene.location,
          label: scene.location,
          url: scene.imageUrl ?? undefined,
          thumbnailUrl: scene.imageUrl ?? undefined,
          prompt: scene.prompt ?? undefined,
          metadata: {
            timeOfDay: scene.timeOfDay,
            description: scene.description,
          },
        })),
        ...(actors as any[]).map((actor) => assetSchema.parse({
          id: actor.id,
          type: 'actor',
          name: actor.name,
          label: actor.name,
          thumbnailUrl: firstReferenceImage(actor.referenceImages),
          metadata: {
            gender: actor.gender,
            ageRange: actor.ageRange,
            height: actor.height,
            bodyType: actor.bodyType,
            appearanceModel: parseJson(actor.appearanceModel, {}),
            performanceModel: parseJson(actor.performanceModel, {}),
            voiceModel: parseJson(actor.voiceModel, {}),
            styleLock: actor.styleLock,
            status: actor.status,
          },
        })),
      ]

      const query = input.query?.trim().toLowerCase()
      const ids = input.ids ? new Set(input.ids) : undefined
      const filtered = assets.filter((asset) => {
        if (ids && !ids.has(asset.id)) return false
        if (!query) return true
        return [asset.name, asset.label, asset.prompt, JSON.stringify(asset.metadata)]
          .some((value) => typeof value === 'string' && value.toLowerCase().includes(query))
      })
      const limit = input.limit ?? 50
      return { assets: filtered.slice(0, limit), total: filtered.length }
    },

    estimate_cost: async (input: EstimateCostInput) => {
      const operations = input.operations ?? input.items ?? []
      const assumptions: string[] = []
      let allKnown = true
      let total = 0
      const items = operations.map((operation) => {
        const type = operation.type ?? 'text'
        const modality = type === 'review' || type === 'other' ? undefined : type
        let candidates = modality ? providerRegistry.find({ modality }) : providerRegistry.list()
        if (operation.provider) {
          const provider = operation.provider.toLowerCase()
          candidates = candidates.filter((record) => record.id.toLowerCase() === provider || record.provider.toLowerCase() === provider)
        }
        if (operation.model) {
          const model = operation.model.toLowerCase()
          const byModel = candidates.filter((record) => record.model?.toLowerCase() === model)
          if (byModel.length) candidates = byModel
        }
        const provider: ProviderRecord | undefined = candidates[0]
        const quantity = operation.quantity ?? 1
        const unitCostUsd = provider?.price ?? null
        const costUsd = unitCostUsd === null ? undefined : unitCostUsd * quantity
        if (costUsd === undefined) {
          allKnown = false
          assumptions.push(`${type} 操作的价格未知，成本保留为 null`)
        } else {
          total += costUsd
        }
        return {
          type,
          provider: provider?.provider ?? operation.provider,
          model: provider?.model ?? operation.model,
          quantity,
          unitCostUsd: unitCostUsd === null ? undefined : unitCostUsd,
          costUsd,
          price: unitCostUsd,
        }
      })

      return {
        currency: input.currency ?? 'USD',
        ...(allKnown ? { totalCostUsd: total, estimatedCostUsd: total } : {}),
        items,
        assumptions,
      }
    },

    review_shot: async (input) => {
      let shot: Record<string, any>
      if (input.shotId) {
        const storyboard = await (db.storyboard as any).findUnique({
          where: { id: input.shotId },
          include: { episode: true },
        })
        if (!storyboard) throw toolError('镜头不存在')
        await loadEpisode(asString(storyboard.episodeId) ?? asString(input.episodeId) ?? contextEpisodeId ?? '')
        shot = storyboard
      } else {
        shot = (input.shot ?? {}) as Record<string, any>
        const scopeEpisodeId = asString(input.episodeId) ?? asString(shot.episodeId) ?? contextEpisodeId
        const scopeDramaId = asString(input.dramaId) ?? contextDramaId
        if (scopeEpisodeId) await loadEpisode(scopeEpisodeId)
        else if (scopeDramaId) await assertDramaAccess(scopeDramaId)
      }

      const issues: Array<{ severity: 'critical' | 'major' | 'minor' | 'info'; category: string; location: string; message: string; recommendation: string }> = []
      const evidence: string[] = []
      let score = 100
      const image = asString(shot.imageUrl) || asString(shot.firstFrameUrl) || asString(shot.lastFrameUrl) || firstReferenceImage(shot.referenceImages)
      const video = asString(shot.videoUrl) || asString(shot.composedUrl)
      const duration = typeof shot.duration === 'number' ? shot.duration : Number(shot.duration)
      const dialogue = asString(shot.dialogue)

      if (!image) {
        score -= 30
        issues.push({ severity: 'major', category: 'visual', location: 'image', message: '镜头缺少图片或参考帧', recommendation: '先生成或绑定镜头图片、首帧或参考图。' })
      } else evidence.push('已找到图片或参考帧')
      if (!video) {
        score -= 30
        issues.push({ severity: 'major', category: 'visual', location: 'video', message: '镜头缺少视频', recommendation: '完成视频生成并绑定 videoUrl。' })
      } else evidence.push('已找到视频')
      if (!Number.isFinite(duration) || duration < 1 || duration > 120) {
        score -= 20
        issues.push({ severity: 'major', category: 'format', location: 'duration', message: '镜头时长异常，应在 1 到 120 秒之间', recommendation: '调整镜头时长后重新生成视频。' })
      } else evidence.push(`时长 ${duration} 秒`) 
      if (!dialogue) {
        score -= 5
        issues.push({ severity: 'info', category: 'story', location: 'dialogue', message: '镜头没有台词', recommendation: '确认这是无对白动作镜头，或补充角色台词。' })
      } else evidence.push('已找到台词')

      score = Math.max(0, Math.min(100, score))
      const status = score >= 80 ? 'pass' : score >= 50 ? 'revise' : 'reject'
      return {
        status,
        passed: status === 'pass',
        score,
        summary: issues.length ? `发现 ${issues.length} 项需要处理的问题。` : '镜头通过规则检查。',
        issues,
        evidence,
      }
    },
  }

  return handlers
}

export interface RunCrewAgentInput {
  agentId: string
  prompt: string
  userId: string
  dramaId?: string
  episodeId?: string
  apiKey?: string
  baseUrl?: string
  model?: string
}

/** Run one crew agent with the host's in-process MCP server. */
export async function* runCrewAgent(input: RunCrewAgentInput): AsyncIterable<AgentEvent> {
  const agent = findAgentById(input.agentId)
  if (!agent) {
    yield { type: 'error', error: `未找到 Agent：${input.agentId}`, agentId: input.agentId }
    return
  }
  if (!input.apiKey) {
    yield { type: 'error', error: '未配置 Anthropic API Key，请先在设置中配置 AI 服务。', agentId: agent.id }
    return
  }

  const handlers = createHostToolHandlers({
    userId: input.userId,
    dramaId: input.dramaId,
    episodeId: input.episodeId,
  })
  const mcpServer = createDomainMcpServer(handlers, { name: MCP_SERVER_NAME })
  const domainToolNames = new Set<string>(TOOL_NAMES)
  const allowedToolNames = agent.toolWhitelist
    .filter((name) => domainToolNames.has(name))
    .map((name) => `mcp__${MCP_SERVER_NAME}__${name}`)

  const engine = new ClaudeAgentEngine()
  yield* engine.runAgent({
    agent,
    prompt: input.prompt,
    tools: [],
    allowedToolNames,
    mcpServers: { [MCP_SERVER_NAME]: mcpServer },
    apiKey: input.apiKey,
    baseUrl: input.baseUrl,
    model: input.model,
  })
}
