import { CREW, CREW_BY_ID } from '@starstage/agent-core/crew'

export const CREW_CONFIG_STORAGE_KEY = 'starstage-crew-config-v1'

export type CrewConfigMode = 'one-click' | 'tune' | 'expert'

export interface CrewAgentConfig {
  enabled: boolean
  model?: string
  temperature: number
  instructionsOverride?: string
  skills: Record<string, boolean>
  tools: Record<string, boolean>
}

export interface CrewConfig {
  mode: CrewConfigMode
  agents: Record<string, CrewAgentConfig>
  providerChain: string[]
  budgetUsd?: number
}

export interface PartialCrewAgentConfig {
  enabled?: boolean
  model?: string
  temperature?: number
  instructionsOverride?: string
  skills?: Record<string, boolean>
  tools?: Record<string, boolean>
}

export interface PartialCrewConfig {
  mode?: CrewConfigMode
  agents?: Record<string, PartialCrewAgentConfig>
  providerChain?: string[]
  budgetUsd?: number
}

interface CrewAgentLike {
  id?: unknown
  role?: unknown
  skills?: unknown
  tools?: unknown
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function uniqueStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((entry): entry is string => typeof entry === 'string' && entry.length > 0))]
}

function readCrewAgents(): CrewAgentLike[] {
  const crew: unknown = CREW
  if (Array.isArray(crew)) return crew.filter(isRecord) as CrewAgentLike[]

  const crewById: unknown = CREW_BY_ID
  if (!isRecord(crewById)) return []
  return Object.values(crewById).filter(isRecord) as CrewAgentLike[]
}

function getAgentIds(): string[] {
  return uniqueStrings(readCrewAgents().map(agent => agent.id))
}

function getAgentDefinition(agentId: string): CrewAgentLike | undefined {
  const crew = readCrewAgents()
  const found = crew.find(agent => agent.id === agentId)
  if (found) return found

  const crewById: unknown = CREW_BY_ID
  if (!isRecord(crewById)) return undefined
  const fallback = crewById[agentId]
  return isRecord(fallback) ? fallback as CrewAgentLike : undefined
}

function getAgentSkillIds(agent: CrewAgentLike | undefined): string[] {
  return uniqueStrings(agent?.skills)
}

function getAgentToolNames(agent: CrewAgentLike | undefined): string[] {
  if (!Array.isArray(agent?.tools)) return []
  return uniqueStrings(agent.tools.map((tool: unknown) => isRecord(tool) ? tool.name : undefined))
}

function isCrewConfigMode(value: unknown): value is CrewConfigMode {
  return value === 'one-click' || value === 'tune' || value === 'expert'
}

function booleanRecord(value: unknown): Record<string, boolean> {
  if (!isRecord(value)) return {}
  return Object.fromEntries(
    Object.entries(value).filter((entry): entry is [string, boolean] => typeof entry[1] === 'boolean'),
  )
}

function defaultAgentConfig(agentId: string): CrewAgentConfig {
  const agent = getAgentDefinition(agentId)
  return {
    enabled: true,
    temperature: 0.7,
    skills: Object.fromEntries(getAgentSkillIds(agent).map(skillId => [skillId, true])),
    tools: Object.fromEntries(getAgentToolNames(agent).map(toolName => [toolName, true])),
  }
}

export function defaultCrewConfig(): CrewConfig {
  const agents: Record<string, CrewAgentConfig> = {}
  for (const agentId of getAgentIds()) agents[agentId] = defaultAgentConfig(agentId)

  return {
    mode: 'one-click',
    agents,
    providerChain: ['agnes', 'edge-tts'],
  }
}

function mergeAgentConfig(
  agentId: string,
  partial: unknown,
): CrewAgentConfig {
  const defaults = defaultAgentConfig(agentId)
  const source = isRecord(partial) ? partial : {}
  const skills = { ...defaults.skills, ...booleanRecord(source.skills) }
  const tools = { ...defaults.tools, ...booleanRecord(source.tools) }
  const temperature = typeof source.temperature === 'number'
    && Number.isFinite(source.temperature)
    && source.temperature >= 0
    && source.temperature <= 2
    ? source.temperature
    : defaults.temperature

  const merged: CrewAgentConfig = {
    enabled: typeof source.enabled === 'boolean' ? source.enabled : defaults.enabled,
    temperature,
    skills,
    tools,
  }

  if (typeof source.model === 'string' && source.model.length > 0) merged.model = source.model
  if (typeof source.instructionsOverride === 'string') {
    merged.instructionsOverride = source.instructionsOverride
  }
  return merged
}

/** Fills current Crew agents and their declared skills/tools while retaining saved values. */
export function mergeWithDefaults(partial: PartialCrewConfig): CrewConfig {
  const source = isRecord(partial) ? partial : {}
  const defaults = defaultCrewConfig()
  const partialAgents = isRecord(source.agents) ? source.agents : {}
  const agentIds = new Set([...Object.keys(defaults.agents), ...Object.keys(partialAgents)])
  const agents: Record<string, CrewAgentConfig> = {}

  for (const agentId of agentIds) {
    agents[agentId] = mergeAgentConfig(agentId, partialAgents[agentId])
  }

  const mode = isCrewConfigMode(source.mode) ? source.mode : defaults.mode
  const providerChain = Array.isArray(source.providerChain)
    ? source.providerChain.filter((provider): provider is string => typeof provider === 'string')
    : defaults.providerChain
  const budgetUsd = typeof source.budgetUsd === 'number'
    && Number.isFinite(source.budgetUsd)
    && source.budgetUsd >= 0
    ? source.budgetUsd
    : undefined

  return {
    mode,
    agents,
    providerChain: [...providerChain],
    ...(budgetUsd === undefined ? {} : { budgetUsd }),
  }
}

function invalidImport(message: string): never {
  throw new Error(`导入失败：${message}`)
}

function validatePartialAgent(agentId: string, value: unknown): PartialCrewAgentConfig {
  if (!isRecord(value)) invalidImport(`「${agentId}」配置必须是对象。`)

  for (const field of ['enabled'] as const) {
    if (field in value && typeof value[field] !== 'boolean') {
      invalidImport(`「${agentId}」的启用状态必须是布尔值。`)
    }
  }
  if ('model' in value && typeof value.model !== 'string') {
    invalidImport(`「${agentId}」的模型必须是字符串。`)
  }
  if ('instructionsOverride' in value && typeof value.instructionsOverride !== 'string') {
    invalidImport(`「${agentId}」的提示词覆盖必须是字符串。`)
  }
  if ('temperature' in value && (
    typeof value.temperature !== 'number'
    || !Number.isFinite(value.temperature)
    || value.temperature < 0
    || value.temperature > 2
  )) {
    invalidImport(`「${agentId}」的温度必须是 0 到 2 之间的数字。`)
  }

  for (const field of ['skills', 'tools'] as const) {
    if (!(field in value)) continue
    if (!isRecord(value[field])) invalidImport(`「${agentId}」的${field === 'skills' ? '技能' : '工具'}配置必须是对象。`)
    if (Object.values(value[field]).some(enabled => typeof enabled !== 'boolean')) {
      invalidImport(`「${agentId}」的${field === 'skills' ? '技能' : '工具'}开关必须是布尔值。`)
    }
  }

  return value as PartialCrewAgentConfig
}

/** Parses a JSON configuration, validates provided values, then fills omitted Crew fields. */
export function importCrewConfig(json: string): CrewConfig {
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    return invalidImport('JSON 格式无效，请检查后重试。')
  }
  if (!isRecord(parsed)) return invalidImport('配置必须是 JSON 对象。')
  if (!isCrewConfigMode(parsed.mode)) return invalidImport('mode 必须是 one-click、tune 或 expert。')
  if (!isRecord(parsed.agents)) return invalidImport('agents 必须是对象。')
  if (!Array.isArray(parsed.providerChain) || parsed.providerChain.some(provider => typeof provider !== 'string')) {
    return invalidImport('providerChain 必须是字符串数组。')
  }
  if ('budgetUsd' in parsed && parsed.budgetUsd !== undefined && (
    typeof parsed.budgetUsd !== 'number'
    || !Number.isFinite(parsed.budgetUsd)
    || parsed.budgetUsd < 0
  )) {
    return invalidImport('budgetUsd 必须是大于或等于 0 的数字。')
  }

  const agents: Record<string, PartialCrewAgentConfig> = {}
  for (const [agentId, agent] of Object.entries(parsed.agents)) {
    agents[agentId] = validatePartialAgent(agentId, agent)
  }

  return mergeWithDefaults({
    mode: parsed.mode,
    agents,
    providerChain: parsed.providerChain as string[],
    ...(typeof parsed.budgetUsd === 'number' ? { budgetUsd: parsed.budgetUsd } : {}),
  })
}

export function exportCrewConfig(config: CrewConfig): string {
  return JSON.stringify(mergeWithDefaults(config), null, 2)
}

export function loadCrewConfig(): CrewConfig {
  if (typeof window === 'undefined') return defaultCrewConfig()
  try {
    const stored = window.localStorage.getItem(CREW_CONFIG_STORAGE_KEY)
    return stored ? importCrewConfig(stored) : defaultCrewConfig()
  } catch {
    return defaultCrewConfig()
  }
}

export function saveCrewConfig(config: CrewConfig): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(CREW_CONFIG_STORAGE_KEY, exportCrewConfig(config))
  } catch {
    // Storage may be unavailable or full; callers can continue using the in-memory config.
  }
}
