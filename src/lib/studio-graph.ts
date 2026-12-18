import type { Character, Episode, Scene, Storyboard } from '@/lib/store'

/** 接受尚未补齐的记录；只读取现有 store 类型中的字段。 */
type Records<T> = readonly (Readonly<Partial<T>> | null | undefined)[] | null | undefined

export interface StudioGraphInput {
  episode?: Readonly<Partial<Episode>> | null
  characters: Records<Character>
  scenes: Records<Scene>
  storyboards: Records<Storyboard>
}

export type StudioNodeType = 'script' | 'character' | 'scene' | 'shot'

export interface StudioNodeMetadata {
  description?: string
  action?: string
  imagePrompt?: string
  videoPrompt?: string
  prompt?: string
  scriptContent?: string
  rawContent?: string
  dialogue?: string
  dialogueChar?: string
  duration?: number | null
  shotNumber?: number | null
  shotType?: string
  cameraAngle?: string
  cameraMovement?: string
  role?: string
  timeOfDay?: string
  /** 按 shotNumber 排序后从 1 开始的顺序；缺少编号的分镜排在最后。 */
  order?: number
  hasAudio?: boolean
  /** 现有时间线直接以 dialogue 作为字幕文本，并无独立的字幕文件字段。 */
  hasSubtitle?: boolean
  /** 将 JSON referenceImages 及资产图片规范化为去重的 URL 列表。 */
  referenceImages: string[]
}

export interface StudioNode {
  id: string
  type: StudioNodeType
  sourceId: string | null
  label: string
  status: string
  thumbnailUrl: string | null
  metadata: StudioNodeMetadata
}

export interface StudioEdge {
  id: string
  source: string
  target: string
  type: 'sequence' | 'character' | 'scene'
  order?: number
  /** 现有 Storyboard 没有角色/场景外键，关联来自文字或参考图匹配。 */
  evidence?: 'text' | 'reference-image'
}

export interface StudioGraph {
  nodes: StudioNode[]
  edges: StudioEdge[]
}

export interface PositionedStudioNode extends StudioNode {
  column: 'script' | 'asset' | 'shot'
  x: number
  y: number
  width: number
  height: number
}

function records<T>(value: Records<T>): Readonly<Partial<T>>[] {
  return Array.isArray(value)
    ? value.filter((item): item is Readonly<Partial<T>> => !!item && typeof item === 'object' && !Array.isArray(item))
    : []
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function positiveNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null
}

function uniqueStrings(values: readonly unknown[]): string[] {
  return [...new Set(values.map(text).filter(Boolean))]
}

function parseReferenceImages(value: unknown): string[] {
  if (Array.isArray(value)) return uniqueStrings(value)
  if (!text(value)) return []
  try {
    const parsed: unknown = JSON.parse(text(value))
    return Array.isArray(parsed) ? uniqueStrings(parsed) : []
  } catch {
    return []
  }
}

function assetImages(asset: Readonly<Partial<Character | Scene>>): string[] {
  return uniqueStrings([
    asset.styleLock ? asset.lockedReferenceImage : asset.imageUrl,
    asset.imageUrl,
    asset.lockedReferenceImage,
  ])
}

function mentions(haystack: string, name: string): boolean {
  if (!name) return false
  const needle = name.toLowerCase()
  // 避免 Ann 被误匹配到 Anna；中文沿用现有分镜面板的名称包含匹配。
  if (/^[\x00-\x7f]+$/.test(needle)) {
    const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return new RegExp(`(^|[^a-z0-9_])${escaped}($|[^a-z0-9_])`, 'i').test(haystack)
  }
  return haystack.toLowerCase().includes(needle)
}

/** 纯数据转换：不访问 store、浏览器、网络，也不修改输入数组或记录。 */
export function buildStudioGraph(input: StudioGraphInput): StudioGraph {
  const nodes: StudioNode[] = []
  const edges: StudioEdge[] = []
  const usedIds = new Set<string>()
  const allocateId = (type: StudioNodeType, sourceId: string | null, index: number) => {
    const base = `${type}:${sourceId || `missing-${index + 1}`}`
    let id = base
    let suffix = 2
    while (usedIds.has(id)) id = `${base}~${suffix++}`
    usedIds.add(id)
    return id
  }

  let script: StudioNode | undefined
  const episode = input?.episode
  if (episode && typeof episode === 'object' && !Array.isArray(episode)) {
    const sourceId = text(episode.id) || null
    const episodeNumber = positiveNumber(episode.episodeNumber)
    script = {
      id: allocateId('script', sourceId, 0),
      type: 'script',
      sourceId,
      label: text(episode.title) || (episodeNumber ? `第 ${episodeNumber} 集` : '未命名剧集'),
      status: text(episode.scriptStatus) || text(episode.status) || 'pending',
      thumbnailUrl: null,
      metadata: {
        scriptContent: text(episode.scriptContent),
        rawContent: text(episode.rawContent),
        duration: positiveNumber(episode.duration),
        referenceImages: [],
      },
    }
    nodes.push(script)
  }

  const assets: { node: StudioNode; matchName: string }[] = []
  records<Character>(input?.characters).forEach((character, index) => {
    const sourceId = text(character.id) || null
    const images = assetImages(character)
    const node: StudioNode = {
      id: allocateId('character', sourceId, index),
      type: 'character',
      sourceId,
      label: text(character.name) || `未命名角色 ${index + 1}`,
      status: images.length ? 'ready' : 'pending',
      thumbnailUrl: images[0] ?? null,
      metadata: {
        description: uniqueStrings([character.appearance, character.personality]).join('\n'),
        imagePrompt: text(character.imagePrompt),
        role: text(character.role),
        referenceImages: images,
      },
    }
    nodes.push(node)
    assets.push({ node, matchName: text(character.name) })
  })

  records<Scene>(input?.scenes).forEach((scene, index) => {
    const sourceId = text(scene.id) || null
    const images = assetImages(scene)
    const node: StudioNode = {
      id: allocateId('scene', sourceId, index),
      type: 'scene',
      sourceId,
      label: text(scene.location) || `未命名场景 ${index + 1}`,
      status: images.length ? 'ready' : 'pending',
      thumbnailUrl: images[0] ?? null,
      metadata: {
        description: text(scene.description),
        prompt: text(scene.prompt),
        timeOfDay: text(scene.timeOfDay),
        referenceImages: images,
      },
    }
    nodes.push(node)
    assets.push({ node, matchName: text(scene.location) })
  })

  const shots = records<Storyboard>(input?.storyboards)
    .map((shot, index) => ({ shot, index }))
    .sort((a, b) => (positiveNumber(a.shot.shotNumber) ?? Infinity) - (positiveNumber(b.shot.shotNumber) ?? Infinity) || a.index - b.index)

  shots.forEach(({ shot, index }, sortedIndex) => {
    const sourceId = text(shot.id) || null
    const references = parseReferenceImages(shot.referenceImages)
    const order = sortedIndex + 1
    const shotNumber = positiveNumber(shot.shotNumber)
    const node: StudioNode = {
      id: allocateId('shot', sourceId, index),
      type: 'shot',
      sourceId,
      label: text(shot.title) || `分镜 ${shotNumber ?? order}`,
      status: text(shot.status) || 'pending',
      thumbnailUrl: text(shot.firstFrameUrl) || text(shot.lastFrameUrl) || references[0] || null,
      metadata: {
        description: text(shot.description),
        action: text(shot.action),
        imagePrompt: text(shot.imagePrompt),
        videoPrompt: text(shot.videoPrompt),
        duration: positiveNumber(shot.duration),
        dialogue: text(shot.dialogue),
        dialogueChar: text(shot.dialogueChar),
        shotNumber,
        shotType: text(shot.shotType),
        cameraAngle: text(shot.cameraAngle),
        cameraMovement: text(shot.cameraMovement),
        order,
        hasAudio: !!text(shot.ttsAudioUrl),
        hasSubtitle: !!text(shot.dialogue),
        referenceImages: references,
      },
    }
    nodes.push(node)
    if (script) {
      edges.push({ id: `${script.id}->${node.id}`, source: script.id, target: node.id, type: 'sequence', order })
    }

    // 与现有分镜面板一致：台词正文中的提及不代表角色出场。
    const description = [shot.description, shot.action, shot.imagePrompt, shot.videoPrompt].map(text).join('\n')
    for (const asset of assets) {
      const imageMatch = asset.node.metadata.referenceImages.some((url) => references.includes(url))
      const haystack = asset.node.type === 'character' ? `${description}\n${text(shot.dialogueChar)}` : description
      if (!imageMatch && !mentions(haystack, asset.matchName)) continue
      edges.push({
        id: `${node.id}->${asset.node.id}`,
        source: node.id,
        target: asset.node.id,
        type: asset.node.type === 'character' ? 'character' : 'scene',
        evidence: imageMatch ? 'reference-image' : 'text',
      })
    }
  })

  return { nodes, edges }
}

/** 角色和场景共用资产列的行计数，保证卡片矩形互不重叠。 */
export function layoutNodes(nodes: readonly StudioNode[]): PositionedStudioNode[] {
  const rows = { script: 0, asset: 0, shot: 0 }
  const columns = { script: 32, asset: 368, shot: 704 }
  return nodes.map((node) => {
    const column = node.type === 'script' ? 'script' : node.type === 'shot' ? 'shot' : 'asset'
    return { ...node, column, x: columns[column], y: 72 + rows[column]++ * 240, width: 232, height: 208 }
  })
}

/** 按原始 status 计数；缺省为 pending，保留未知状态而不丢失记录。 */
export function shotStatusSummary(storyboards: Records<Storyboard>): Record<string, number> {
  const counts = new Map<string, number>()
  for (const shot of records<Storyboard>(storyboards)) {
    const status = text(shot.status) || 'pending'
    counts.set(status, (counts.get(status) ?? 0) + 1)
  }
  return Object.fromEntries(counts)
}
