/** Domain memory and deterministic prompt assembly helpers for agent-core. */

export interface MemoryProvenance {
  /** Where the fact came from, such as `episode-decision`, `skill`, or `tool-result`. */
  source: string
  id?: string
  episodeId?: string
  taskId?: string
  skillId?: string
  decisionId?: string
  /** Provenance retained when a working-memory observation is distilled. */
  derivedFrom?: readonly MemoryProvenance[]
}

export interface MemoryMetadata {
  provenance: MemoryProvenance
  /** Superseded entries stay in storage for audit, but are omitted from prompts. */
  superseded: boolean
}

export type ProductionValue =
  | string
  | number
  | boolean
  | null
  | readonly ProductionValue[]
  | { readonly [key: string]: ProductionValue }

export interface ProductionStateFact extends MemoryMetadata {
  id: string
  key: string
  value: ProductionValue
}

/** Current, structured truth for a production. Each group is independently attributable. */
export interface ProductionState extends MemoryMetadata {
  productionId: string
  episodeId?: string
  shotId?: string
  actorProfiles?: readonly ProductionStateFact[]
  characters?: readonly ProductionStateFact[]
  costumes?: readonly ProductionStateFact[]
  scenes?: readonly ProductionStateFact[]
  props?: readonly ProductionStateFact[]
  camera?: readonly ProductionStateFact[]
  previousFrame?: readonly ProductionStateFact[]
}

export type EpisodeMemoryKind = 'summary' | 'foreshadowing' | 'decision' | 'take-selection' | 'dialogue-edit'

export interface EpisodeMemory extends MemoryMetadata {
  id: string
  episodeId: string
  kind: EpisodeMemoryKind
  content: string
  createdAt?: string
  validUntil?: string
  episodeNumber?: number
}

export type SemanticMemoryCategory = 'script' | 'review' | 'preference' | 'style' | 'other'

export interface SemanticMemory extends MemoryMetadata {
  id: string
  category: SemanticMemoryCategory
  content: string
  relevance?: number
  updatedAt?: string
}

export interface ContextSkill {
  id: string
  content: string
  /** Defaults to a skill provenance record containing `id`. */
  provenance?: MemoryProvenance
  /** Optional configured order; IDs break ties and make ordering deterministic. */
  order?: number
}

export interface ContextBudget {
  /** Hard prompt budget. Protected sections remain intact if they alone exceed it. */
  totalTokens: number
  /** Per-section targets. System, skills, production state, and input are protected. */
  quotas: {
    systemSkills: number
    productionState: number
    episodeMemory: number
    semanticMemory: number
    currentInput: number
  }
}

export type ContextSectionKind =
  | 'system'
  | 'skill'
  | 'actor-profile'
  | 'production-state'
  | 'episode-memory'
  | 'semantic-memory'
  | 'input'

export interface ContextSection {
  id: string
  kind: ContextSectionKind
  content: string
  provenance: readonly MemoryProvenance[]
  tokens: number
  compressed: boolean
}

export interface ContextBuildInput {
  systemPrompt: string
  skills?: readonly ContextSkill[]
  productionState: ProductionState
  episodeMemories?: readonly EpisodeMemory[]
  semanticMemories?: readonly SemanticMemory[]
  currentInput: string
  currentInputProvenance?: MemoryProvenance
  budget: ContextBudget
  /** Supply the target model's tokenizer for accurate accounting. */
  countTokens?: (text: string) => number
}

export interface BuiltContext {
  /** Ordered from cache-stable prefix through shot state and variable recall to input. */
  sections: readonly ContextSection[]
  text: string
  totalTokens: number
  budgetTokens: number
  overBudgetBy: number
  quotaUsage: ContextBudget['quotas']
}

export interface ContextBuilder {
  build(input: ContextBuildInput): BuiltContext
}

/** A conservative, dependency-free estimate. Inject a model tokenizer when available. */
export function estimateTokens(text: string): number {
  let asciiCharacters = 0
  let nonAsciiCharacters = 0
  for (const character of text) {
    if (character.codePointAt(0)! > 0x7f) nonAsciiCharacters += 1
    else asciiCharacters += 1
  }
  return nonAsciiCharacters + Math.ceil(asciiCharacters / 4)
}

function lexicalCompare(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0
}

function compareById<T extends { id: string }>(left: T, right: T): number {
  return lexicalCompare(left.id, right.id)
}

function stableJson(value: ProductionValue): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? String(value)
  if (Array.isArray(value)) return `[${value.map(item => stableJson(item)).join(',')}]`
  const object = value as { readonly [key: string]: ProductionValue }
  return `{${Object.keys(object).sort(lexicalCompare).map(key => `${JSON.stringify(key)}:${stableJson(object[key])}`).join(',')}}`
}

function productionSection(
  id: string,
  kind: 'actor-profile' | 'production-state',
  facts: readonly ProductionStateFact[] | undefined,
  state: ProductionState,
  countTokens: (text: string) => number,
): ContextSection | undefined {
  const currentFacts = (facts ?? []).filter(fact => !fact.superseded).slice().sort(compareById)
  if (!currentFacts.length) return undefined
  const provenance = [state.provenance, ...currentFacts.map(fact => fact.provenance)]
  const content = currentFacts.map(fact => `${fact.key}: ${stableJson(fact.value)}`).join('\n')
  return {
    id,
    kind,
    content,
    provenance,
    tokens: countTokens(content),
    compressed: false,
  }
}

function truncateToTokenLimit(
  content: string,
  tokenLimit: number,
  countTokens: (text: string) => number,
): string {
  if (tokenLimit <= 0 || !content) return ''
  if (countTokens(content) <= tokenLimit) return content

  const characters = Array.from(content)
  const marker = '…'
  if (countTokens(marker) > tokenLimit) {
    let low = 0
    let high = characters.length
    while (low < high) {
      const middle = Math.ceil((low + high) / 2)
      if (countTokens(characters.slice(0, middle).join('')) <= tokenLimit) low = middle
      else high = middle - 1
    }
    return characters.slice(0, low).join('')
  }

  let low = 0
  let high = characters.length
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (countTokens(`${characters.slice(0, middle).join('')}${marker}`) <= tokenLimit) low = middle
    else high = middle - 1
  }
  return `${characters.slice(0, low).join('')}${marker}`
}

function fitMemoryToQuota(
  sections: readonly ContextSection[],
  quota: number,
  countTokens: (text: string) => number,
): ContextSection[] {
  let remaining = Math.max(0, quota)
  const fitted: ContextSection[] = []
  for (const section of sections) {
    if (remaining <= 0) break
    const content = truncateToTokenLimit(section.content, remaining, countTokens)
    if (!content) continue
    const tokens = countTokens(content)
    fitted.push({ ...section, content, tokens, compressed: section.compressed || content !== section.content })
    remaining = Math.max(0, remaining - tokens)
  }
  return fitted
}

function joinedText(sections: readonly ContextSection[]): string {
  return sections.map(section => section.content).join('\n\n')
}

function squeezeMemory(
  sections: ContextSection[],
  memoryKind: 'semantic-memory' | 'episode-memory',
  excess: number,
  countTokens: (text: string) => number,
): { sections: ContextSection[]; excess: number } {
  if (excess <= 0) return { sections, excess }
  let remainingExcess = excess
  const indexes = sections.map((section, index) => section.kind === memoryKind ? index : -1).filter(index => index >= 0).reverse()
  for (const index of indexes) {
    if (remainingExcess <= 0) break
    const section = sections[index]
    const before = countTokens(joinedText(sections))
    const target = Math.max(0, section.tokens - remainingExcess)
    const content = truncateToTokenLimit(section.content, target, countTokens)
    if (!content) sections.splice(index, 1)
    else sections[index] = {
      ...section,
      content,
      tokens: countTokens(content),
      compressed: true,
    }
    const after = countTokens(joinedText(sections))
    const reduction = Math.max(0, before - after)
    remainingExcess = Math.max(0, remainingExcess - reduction)
  }
  return { sections, excess: remainingExcess }
}

function episodeOrder(left: EpisodeMemory, right: EpisodeMemory): number {
  if (left.episodeNumber !== undefined && right.episodeNumber !== undefined && left.episodeNumber !== right.episodeNumber) {
    return right.episodeNumber - left.episodeNumber
  }
  if (left.episodeNumber !== undefined && right.episodeNumber === undefined) return -1
  if (left.episodeNumber === undefined && right.episodeNumber !== undefined) return 1
  const timeOrder = lexicalCompare(right.createdAt ?? '', left.createdAt ?? '')
  return timeOrder || lexicalCompare(left.episodeId, right.episodeId) || lexicalCompare(left.id, right.id)
}

function semanticOrder(left: SemanticMemory, right: SemanticMemory): number {
  const relevanceOrder = (right.relevance ?? 0) - (left.relevance ?? 0)
  if (relevanceOrder) return relevanceOrder
  const timeOrder = lexicalCompare(right.updatedAt ?? '', left.updatedAt ?? '')
  return timeOrder || compareById(left, right)
}

/** Build a stable prompt prefix, then fit semantic recall before episode summaries. */
export function buildContext(input: ContextBuildInput): BuiltContext {
  const countTokens = input.countTokens ?? estimateTokens
  const state = input.productionState
  const sections: ContextSection[] = []

  if (input.systemPrompt) {
    sections.push({
      id: 'system', kind: 'system', content: input.systemPrompt,
      provenance: [{ source: 'system' }], tokens: countTokens(input.systemPrompt), compressed: false,
    })
  }

  for (const skill of (input.skills ?? []).slice().sort((left, right) => {
    const order = (left.order ?? 0) - (right.order ?? 0)
    return order || lexicalCompare(left.id, right.id)
  })) {
    sections.push({
      id: `skill:${skill.id}`, kind: 'skill', content: skill.content,
      provenance: [skill.provenance ?? { source: 'skill', skillId: skill.id, id: skill.id }],
      tokens: countTokens(skill.content), compressed: false,
    })
  }

  if (!state.superseded) {
    const stableActors = productionSection('production:actor-profiles', 'actor-profile', state.actorProfiles, state, countTokens)
    if (stableActors) sections.push(stableActors)

    const dynamicGroups: readonly [string, readonly ProductionStateFact[] | undefined][] = [
      ['characters', state.characters],
      ['costumes', state.costumes],
      ['scenes', state.scenes],
      ['props', state.props],
      ['camera', state.camera],
      ['previous-frame', state.previousFrame],
    ]
    for (const [group, facts] of dynamicGroups) {
      const section = productionSection(`production:${group}`, 'production-state', facts, state, countTokens)
      if (section) sections.push(section)
    }
  }

  const episodeSections = (input.episodeMemories ?? [])
    .filter(memory => !memory.superseded)
    .slice().sort(episodeOrder)
    .map(memory => ({
      id: `episode-memory:${memory.id}`, kind: 'episode-memory' as const, content: memory.content,
      provenance: [memory.provenance], tokens: countTokens(memory.content), compressed: false,
    }))
  sections.push(...fitMemoryToQuota(episodeSections, input.budget.quotas.episodeMemory, countTokens))

  const semanticSections = (input.semanticMemories ?? [])
    .filter(memory => !memory.superseded)
    .slice().sort(semanticOrder)
    .map(memory => ({
      id: `semantic-memory:${memory.id}`, kind: 'semantic-memory' as const, content: memory.content,
      provenance: [memory.provenance], tokens: countTokens(memory.content), compressed: false,
    }))
  sections.push(...fitMemoryToQuota(semanticSections, input.budget.quotas.semanticMemory, countTokens))

  if (input.currentInput) {
    sections.push({
      id: 'input', kind: 'input', content: input.currentInput,
      provenance: [input.currentInputProvenance ?? { source: 'current-input' }],
      tokens: countTokens(input.currentInput), compressed: false,
    })
  }

  const initialTextTokens = countTokens(joinedText(sections))
  const memoryOverage = Math.max(0, initialTextTokens - input.budget.totalTokens)

  let fittedSections = sections.slice()
  const semanticSqueeze = squeezeMemory(fittedSections, 'semantic-memory', memoryOverage, countTokens)
  fittedSections = semanticSqueeze.sections
  const episodeSqueeze = squeezeMemory(fittedSections, 'episode-memory', semanticSqueeze.excess, countTokens)
  fittedSections = episodeSqueeze.sections

  const text = joinedText(fittedSections)
  const totalTokens = countTokens(text)
  const quotaUsage: ContextBudget['quotas'] = {
    systemSkills: fittedSections.filter(section => section.kind === 'system' || section.kind === 'skill').reduce((total, section) => total + section.tokens, 0),
    productionState: fittedSections.filter(section => section.kind === 'actor-profile' || section.kind === 'production-state').reduce((total, section) => total + section.tokens, 0),
    episodeMemory: fittedSections.filter(section => section.kind === 'episode-memory').reduce((total, section) => total + section.tokens, 0),
    semanticMemory: fittedSections.filter(section => section.kind === 'semantic-memory').reduce((total, section) => total + section.tokens, 0),
    currentInput: fittedSections.filter(section => section.kind === 'input').reduce((total, section) => total + section.tokens, 0),
  }

  return {
    sections: fittedSections,
    text,
    totalTokens,
    budgetTokens: input.budget.totalTokens,
    overBudgetBy: Math.max(0, totalTokens - input.budget.totalTokens),
    quotaUsage,
  }
}

export const ContextBuilder: ContextBuilder = { build: buildContext }

export interface WorkingMemoryEntry {
  id: string
  content: string
  provenance: MemoryProvenance
}

export interface EpisodeMemoryDraft {
  id: string
  episodeId: string
  kind: EpisodeMemoryKind
  content: string
  createdAt?: string
  validUntil?: string
  episodeNumber?: number
}

export interface SemanticMemoryDraft {
  id: string
  category: SemanticMemoryCategory
  content: string
  relevance?: number
  updatedAt?: string
}

export interface MemoryDistillationContext {
  now: string
  episodeId?: string
  episodeNumber?: number
}

/** Host supplied extractors decide what working-memory observations become durable. */
export interface MemoryDistiller {
  toEpisode(item: WorkingMemoryEntry, context: MemoryDistillationContext): EpisodeMemoryDraft | undefined
  toSemantic(item: WorkingMemoryEntry, context: MemoryDistillationContext): SemanticMemoryDraft | undefined
}

export interface DistilledMemories {
  episodes: readonly EpisodeMemory[]
  semantics: readonly SemanticMemory[]
}

/** Run both domain distillers and retain an auditable link to each working-memory source. */
export function distillWorkMemory(
  workingMemory: readonly WorkingMemoryEntry[],
  context: MemoryDistillationContext,
  distiller: MemoryDistiller,
): DistilledMemories {
  const episodes: EpisodeMemory[] = []
  const semantics: SemanticMemory[] = []

  for (const item of workingMemory) {
    const provenance: MemoryProvenance = {
      source: 'work-memory',
      id: item.id,
      taskId: item.provenance.taskId,
      derivedFrom: [item.provenance],
    }
    const episode = distiller.toEpisode(item, context)
    if (episode) {
      episodes.push({
        ...episode,
        episodeId: episode.episodeId || context.episodeId || '',
        createdAt: episode.createdAt ?? context.now,
        episodeNumber: episode.episodeNumber ?? context.episodeNumber,
        provenance,
        superseded: false,
      })
    }
    const semantic = distiller.toSemantic(item, context)
    if (semantic) {
      semantics.push({
        ...semantic,
        updatedAt: semantic.updatedAt ?? context.now,
        provenance,
        superseded: false,
      })
    }
  }

  return { episodes, semantics }
}
