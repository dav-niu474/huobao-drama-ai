/**
 * Provider capability registry and deterministic routing helpers.
 *
 * This module is deliberately independent of the provider adapters. It only
 * describes what a provider can do and makes routing decisions from that
 * description, so callers can use it in both server and client code.
 */

export type Modality = 'text' | 'image' | 'video' | 'tts'

export interface ProviderCapabilities {
  /** Modalities served by this provider entry. */
  modalities: readonly Modality[]
  /** Whether one or more reference images can be supplied. */
  referenceImage?: boolean
  /** Whether a first frame can be supplied. */
  firstFrame?: boolean
  /** Whether a last frame can be supplied. */
  lastFrame?: boolean
  /** Whether the provider can generate native audio with a video. */
  nativeAudio?: boolean
  /** Maximum supported video duration, in seconds. null means unknown. */
  maxDurationSeconds?: number | null
  /** Unit price, when known. null means unknown. */
  price?: number | null
  /** Health score. Higher values are preferred. */
  health?: number
  /** Explicit free flag. A zero price is also considered free. */
  free?: boolean

  // Accepted aliases make hand-authored capability records less error-prone.
  supportsReferenceImage?: boolean
  supportsFirstFrame?: boolean
  supportsLastFrame?: boolean
  supportsNativeAudio?: boolean
  maxDuration?: number | null
}

export interface ProviderDefinition {
  id: string
  provider?: string
  name?: string
  model?: string
  capabilities?: Partial<ProviderCapabilities>

  // Top-level fields are accepted as a concise form of capabilities.
  modalities?: readonly Modality[]
  referenceImage?: boolean
  firstFrame?: boolean
  lastFrame?: boolean
  nativeAudio?: boolean
  maxDurationSeconds?: number | null
  price?: number | null
  health?: number
  free?: boolean
  supportsReferenceImage?: boolean
  supportsFirstFrame?: boolean
  supportsLastFrame?: boolean
  supportsNativeAudio?: boolean
  maxDuration?: number | null
}

export interface ProviderRecord {
  id: string
  provider: string
  name: string
  model?: string
  capabilities: Required<Pick<ProviderCapabilities,
    'modalities' | 'referenceImage' | 'firstFrame' | 'lastFrame' |
    'nativeAudio' | 'maxDurationSeconds' | 'price' | 'health' | 'free'
  >>
  price: number | null
  health: number
  free: boolean
}

export interface CapabilityRequirement {
  modality?: Modality
  modalities?: readonly Modality[]
  referenceImage?: boolean
  firstFrame?: boolean
  lastFrame?: boolean
  nativeAudio?: boolean
  maxDurationSeconds?: number
  maxDuration?: number
  requires?: Partial<CapabilityRequirement>
}

export type ProviderSource = CapabilityRegistry | readonly (ProviderDefinition | ProviderRecord)[]

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function asPrice(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
}

function asHealth(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 1
}

function asMaxDuration(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
}

function capabilityValue<T>(
  definition: ProviderDefinition,
  capabilities: Partial<ProviderCapabilities>,
  key: keyof ProviderDefinition,
  capabilityKey: keyof ProviderCapabilities,
  aliasKey?: keyof ProviderDefinition,
  capabilityAliasKey?: keyof ProviderCapabilities,
): T | undefined {
  const direct = definition[key]
  if (direct !== undefined) return direct as T
  const alias = aliasKey ? definition[aliasKey] : undefined
  if (alias !== undefined) return alias as T
  const value = capabilities[capabilityKey]
  if (value !== undefined) return value as T
  const capabilityAlias = capabilityAliasKey ? capabilities[capabilityAliasKey] : undefined
  return capabilityAlias as T | undefined
}

/** Normalize concise and nested records into one stable shape. */
export function normalizeProvider(definition: ProviderDefinition | ProviderRecord): ProviderRecord {
  const capabilities = definition.capabilities || {}
  const modalities = capabilityValue<readonly Modality[]>(definition, capabilities, 'modalities', 'modalities') || []
  const referenceImage = asBoolean(
    capabilityValue<boolean>(definition, capabilities, 'referenceImage', 'referenceImage', 'supportsReferenceImage', 'supportsReferenceImage'),
    false,
  )
  const firstFrame = asBoolean(
    capabilityValue<boolean>(definition, capabilities, 'firstFrame', 'firstFrame', 'supportsFirstFrame', 'supportsFirstFrame'),
    false,
  )
  const lastFrame = asBoolean(
    capabilityValue<boolean>(definition, capabilities, 'lastFrame', 'lastFrame', 'supportsLastFrame', 'supportsLastFrame'),
    false,
  )
  const nativeAudio = asBoolean(
    capabilityValue<boolean>(definition, capabilities, 'nativeAudio', 'nativeAudio', 'supportsNativeAudio', 'supportsNativeAudio'),
    false,
  )
  const maxDurationSeconds = asMaxDuration(
    capabilityValue<number | null>(definition, capabilities, 'maxDurationSeconds', 'maxDurationSeconds', 'maxDuration', 'maxDuration'),
  )
  const price = asPrice(capabilityValue<number | null>(definition, capabilities, 'price', 'price'))
  const health = asHealth(capabilityValue<number>(definition, capabilities, 'health', 'health'))
  const explicitFree = capabilityValue<boolean>(definition, capabilities, 'free', 'free')
  const free = explicitFree === true || price === 0

  return {
    id: definition.id,
    provider: definition.provider || definition.id,
    name: definition.name || definition.provider || definition.id,
    ...(definition.model ? { model: definition.model } : {}),
    capabilities: {
      modalities: [...modalities],
      referenceImage,
      firstFrame,
      lastFrame,
      nativeAudio,
      maxDurationSeconds,
      price,
      health,
      free,
    },
    price,
    health,
    free,
  }
}

export class CapabilityRegistry {
  private readonly records = new Map<string, ProviderRecord>()

  constructor(entries: readonly (ProviderDefinition | ProviderRecord)[] = BUILTIN_PROVIDERS) {
    for (const entry of entries) this.register(entry)
  }

  register(entry: ProviderDefinition | ProviderRecord): ProviderRecord
  register(id: string, entry: Omit<ProviderDefinition, 'id'>): ProviderRecord
  register(entryOrId: ProviderDefinition | ProviderRecord | string, entry?: Omit<ProviderDefinition, 'id'>): ProviderRecord {
    const definition = typeof entryOrId === 'string' ? { ...entry, id: entryOrId } : entryOrId
    const record = normalizeProvider(definition as ProviderDefinition | ProviderRecord)
    this.records.set(record.id, record)
    return record
  }

  upsert(entry: ProviderDefinition | ProviderRecord): ProviderRecord {
    return this.register(entry)
  }

  get(id: string): ProviderRecord | undefined {
    return this.records.get(id)
  }

  has(id: string): boolean {
    return this.records.has(id)
  }

  list(): ProviderRecord[] {
    return [...this.records.values()]
  }

  all(): ProviderRecord[] {
    return this.list()
  }

  clear(): void {
    this.records.clear()
  }

  find(requirement: CapabilityRequirement = {}): ProviderRecord[] {
    return routeProviders(this, requirement)
  }
}

function sourceRecords(source: ProviderSource): ProviderRecord[] {
  return source instanceof CapabilityRegistry ? source.list() : source.map(normalizeProvider)
}

function mergedRequirement(requirement: CapabilityRequirement): CapabilityRequirement {
  return { ...(requirement.requires || {}), ...requirement }
}

function supports(record: ProviderRecord, requirement: CapabilityRequirement): boolean {
  const required = mergedRequirement(requirement)
  const modalities = required.modalities || (required.modality ? [required.modality] : [])
  if (modalities.some((modality) => !record.capabilities.modalities.includes(modality))) return false
  if (required.referenceImage === true && !record.capabilities.referenceImage) return false
  if (required.firstFrame === true && !record.capabilities.firstFrame) return false
  if (required.lastFrame === true && !record.capabilities.lastFrame) return false
  if (required.nativeAudio === true && !record.capabilities.nativeAudio) return false

  const requestedDuration = required.maxDurationSeconds ?? required.maxDuration
  if (requestedDuration !== undefined) {
    const maximum = record.capabilities.maxDurationSeconds
    if (maximum === null || maximum < requestedDuration) return false
  }
  return true
}

function compareProviders(a: { record: ProviderRecord; index: number }, b: { record: ProviderRecord; index: number }): number {
  if (a.record.free !== b.record.free) return a.record.free ? -1 : 1
  if (a.record.health !== b.record.health) return b.record.health - a.record.health

  const aPrice = a.record.price
  const bPrice = b.record.price
  if (aPrice === null && bPrice !== null) return 1
  if (aPrice !== null && bPrice === null) return -1
  if (aPrice !== null && bPrice !== null && aPrice !== bPrice) return aPrice - bPrice
  return a.index - b.index
}

/** Filter by requested capabilities and then rank free, healthy, inexpensive providers. */
export function routeProviders(source: ProviderSource, requirement: CapabilityRequirement = {}): ProviderRecord[] {
  return sourceRecords(source)
    .map((record, index) => ({ record, index }))
    .filter(({ record }) => supports(record, requirement))
    .sort(compareProviders)
    .map(({ record }) => record)
}

export const route = routeProviders

function failedSet(failed: readonly string[]): Set<string> {
  return new Set(failed)
}

function isStringList(value: CapabilityRequirement | readonly string[]): value is readonly string[] {
  return Array.isArray(value)
}

/**
 * Return a deterministic fallback chain. Failed ids are removed while the
 * normal capability ranking is retained.
 */
export function buildFallbackChain(
  source: ProviderSource,
  requirement?: CapabilityRequirement,
  failedIds?: readonly string[],
): ProviderRecord[]
export function buildFallbackChain(
  source: ProviderSource,
  failedIds?: readonly string[],
): ProviderRecord[]
export function buildFallbackChain(
  source: ProviderSource,
  requirementOrFailed: CapabilityRequirement | readonly string[] = {},
  failedIds: readonly string[] = [],
): ProviderRecord[] {
  const requirement: CapabilityRequirement = isStringList(requirementOrFailed) ? {} : requirementOrFailed
  const failed: readonly string[] = isStringList(requirementOrFailed) ? requirementOrFailed : failedIds
  const excluded = failedSet(failed)
  return routeProviders(source, requirement).filter((record) => !excluded.has(record.id) && !excluded.has(record.provider))
}

/** Static, side-effect-free router API. */
export const Router = {
  route: routeProviders,
  routeProviders,
  fallbackChain: buildFallbackChain,
  buildFallbackChain,
} as const

/** Optional stateful facade; all decisions still delegate to pure functions. */
export class ProviderRouter {
  constructor(private readonly source: ProviderSource = BUILTIN_PROVIDERS) {}

  route(requirement: CapabilityRequirement = {}): ProviderRecord[] {
    return routeProviders(this.source, requirement)
  }

  buildFallbackChain(requirement?: CapabilityRequirement, failedIds?: readonly string[]): ProviderRecord[] {
    return buildFallbackChain(this.source, requirement, failedIds)
  }
}

export type SubmissionState = 'idle' | 'queued' | 'submitted' | 'unknown'
export type SubmissionEvent = 'queue' | 'submit' | 'unknown'

/** Only an idle operation may be submitted. Unknown means the outcome is unclear, so retrying is unsafe. */
export function canSubmit(state: SubmissionState): boolean {
  return state === 'idle'
}

export function canResubmit(state: SubmissionState): boolean {
  return canSubmit(state)
}

export function transitionSubmission(state: SubmissionState, event: SubmissionEvent): SubmissionState {
  if (state === 'idle') {
    if (event === 'queue') return 'queued'
    if (event === 'submit') return 'submitted'
    return 'unknown'
  }
  // A queued operation may receive its final submit result. Every non-idle
  // state blocks a new submit, and submitted/unknown are terminal.
  if (state === 'queued' && event === 'submit') return 'submitted'
  if (state === 'queued' && event === 'unknown') return 'unknown'
  return state
}

export class SubmissionStateMachine {
  private current: SubmissionState

  constructor(initial: SubmissionState = 'idle') {
    this.current = initial
  }

  get state(): SubmissionState {
    return this.current
  }

  canSubmit(): boolean {
    return canSubmit(this.current)
  }

  dispatch(event: SubmissionEvent): SubmissionState {
    this.current = transitionSubmission(this.current, event)
    return this.current
  }

  queue(): SubmissionState {
    return this.dispatch('queue')
  }

  markSubmitted(): SubmissionState {
    return this.dispatch('submit')
  }

  markUnknown(): SubmissionState {
    return this.dispatch('unknown')
  }

}

export const BUILTIN_PROVIDERS: readonly ProviderDefinition[] = [
  {
    id: 'agnes-text', provider: 'agnes', name: 'Agnes AI 文本', model: 'agnes-2.5-flash',
    modalities: ['text'], price: 0, free: true,
  },
  {
    id: 'agnes-image', provider: 'agnes', name: 'Agnes AI 图片', model: 'agnes-image-2.5-flash',
    modalities: ['image'],
  },
  {
    id: 'agnes-video', provider: 'agnes', name: 'Agnes AI 视频', model: 'agnes-video-2.5-flash',
    modalities: ['video'], firstFrame: true, lastFrame: true, maxDurationSeconds: null,
  },
  {
    id: 'edge-tts', provider: 'edge-tts', name: 'Edge TTS', model: 'zh-CN-XiaoxiaoNeural',
    modalities: ['tts'], price: 0, free: true,
  },
  {
    id: 'seedance', provider: 'scnet', name: 'Seedance（国家超算互联网）', model: 'Seedance2.0',
    modalities: ['video'], referenceImage: true, firstFrame: true, lastFrame: true,
    nativeAudio: false, maxDurationSeconds: 15, price: null,
  },
  {
    id: 'seedance-volcengine', provider: 'volcengine', name: '火山引擎 Seedance', model: 'doubao-seedance-2-0-260128',
    modalities: ['video'], firstFrame: true, lastFrame: false, nativeAudio: false, maxDurationSeconds: 12, price: null,
  },
  {
    id: 'kling', provider: 'kling', name: 'Kling',
    modalities: ['video'], price: null,
  },
  {
    id: 'minimax-image', provider: 'minimax', name: 'MiniMax 图片', model: 'MiniMax-Image-01',
    modalities: ['image'], referenceImage: true, price: null,
  },
  {
    id: 'minimax-video', provider: 'minimax', name: 'MiniMax 视频', model: 'minimax-hailuo-2.3',
    modalities: ['video'], firstFrame: true, lastFrame: true, price: null,
  },
  {
    id: 'minimax-tts', provider: 'minimax', name: 'MiniMax TTS', model: 'speech-2.8-hd',
    modalities: ['tts'], price: null,
  },
] as const

export const DEFAULT_PROVIDER_CAPABILITIES = BUILTIN_PROVIDERS
