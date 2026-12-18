import { db } from '@/lib/db'
import { PROVIDER_PRESETS, type AiCategory } from '@/lib/provider-presets'
import { isPlaceholderKey, generationContext } from './shared'
import { selectGenerationModel } from './resolution'

// ============================================================
// DB-backed provider config
// ============================================================

export interface ProviderConfig {
  category: AiCategory
  provider: string
  name: string
  apiKey: string
  baseUrl: string
  model: string
  isActive: boolean
  protocol?: string
  models?: string | null
  imageUnitPrice?: number | null
  imagePriceCurrency?: string | null
}

/**
 * Load the active provider config for a given category from DB.
 * Falls back to env vars if no DB config is active.
 */

// Map of EOL (end-of-life) model IDs to their recommended replacements.
// When a stored DB record uses one of these, we transparently substitute the stable model.
const EOL_MODEL_REPLACEMENTS: Record<string, string> = {
  'z-ai/glm-5.1': 'meta/llama-3.3-70b-instruct',
  'deepseek-ai/deepseek-v4-pro': 'meta/llama-3.3-70b-instruct',
}

function resolveModel(provider: string, storedModel: string, preset?: { defaultModel?: string }): string {
  // If stored model exists and is NOT in the EOL list, use it
  if (storedModel && !EOL_MODEL_REPLACEMENTS[storedModel]) {
    return storedModel
  }
  // If stored model IS in the EOL list, replace it
  if (storedModel && EOL_MODEL_REPLACEMENTS[storedModel]) {
    console.warn(`[ai-config] Stored model '${storedModel}' for provider '${provider}' is EOL — substituting '${EOL_MODEL_REPLACEMENTS[storedModel]}'`)
    return EOL_MODEL_REPLACEMENTS[storedModel]
  }
  // Fall back to preset default
  return preset?.defaultModel || ''
}

export async function getActiveProvider(category: AiCategory): Promise<ProviderConfig | null> {
  // Try DB first
  const dbProvider = await db.aiProvider.findFirst({
    where: { category, isActive: true },
    orderBy: { sort: 'asc' },
  })

  // Check if the provider is explicitly set as active in DB
  // Some providers (like z-ai-sdk) don't need an API key
  const noKeyProviders: string[] = ['z-ai-sdk', 'edge-tts']

  if (dbProvider) {
    // Use DB record if it's active — even if apiKey is empty
    // (apiKey may come from env vars, or the provider may not need one)
    // Find preset for this provider to get defaults and env var fallbacks
    const preset = PROVIDER_PRESETS[category]?.find((p) => p.provider === dbProvider.provider)
    const needsNoKey = noKeyProviders.includes(dbProvider.provider)
    const realDbKey = isPlaceholderKey(dbProvider.apiKey) ? '' : dbProvider.apiKey
    const extendedProvider = dbProvider as typeof dbProvider & { protocol?: string | null; models?: string | null }
    const envApiKey = preset?.envKey ? (process.env[preset.envKey] || process.env[preset.envKey.toLowerCase()] || '') : ''
    const realEnvKey = isPlaceholderKey(envApiKey) ? '' : envApiKey
    // Only use this DB record if it has a non-placeholder apiKey, can fall back to env, or doesn't need one
    if (realDbKey || realEnvKey || needsNoKey) {
      return {
        category,
        provider: dbProvider.provider,
        name: dbProvider.name || preset?.name || dbProvider.provider,
        apiKey: realDbKey || realEnvKey,
        baseUrl: dbProvider.baseUrl || preset?.defaultBaseUrl || '',
        model: resolveModel(dbProvider.provider, dbProvider.model, preset),
        isActive: true,
        protocol: extendedProvider.protocol || undefined,
        models: extendedProvider.models,
        imageUnitPrice: dbProvider.imageUnitPrice,
        imagePriceCurrency: dbProvider.imagePriceCurrency,
      }
    }
    throw new Error(`平台${category}供应商「${dbProvider.name || dbProvider.provider}」缺少有效 API Key，请前往设置检查配置。`)
  }

  // Fallback: check env vars (only for providers that have env keys)
  // Supports both uppercase and lowercase env var names
  const presets = PROVIDER_PRESETS[category]
  for (const preset of presets) {
    if (!preset.envKey) continue
    const rawApiKey = process.env[preset.envKey]
      || process.env[preset.envKey.toLowerCase()]
      || process.env[preset.envKey.toUpperCase()]
      || (preset.provider === 'openrouter' ? process.env['OpenRouter_API_KEY'] : '')
      || (preset.provider === 'sensenova' ? process.env['SENSENOVA_KEY'] : '')
      || (preset.provider === 'mimo' ? process.env['MIMO_API_KEY'] : '')
      || ''
    // Skip placeholder keys so we fall through to the next configured provider
    const apiKey = isPlaceholderKey(rawApiKey) ? '' : rawApiKey
    if (apiKey) {
      return {
        category,
        provider: preset.provider,
        name: preset.name,
        apiKey,
        baseUrl: preset.defaultBaseUrl,
        model: preset.defaultModel,
        isActive: true,
      }
    }
  }

  // Only use the built-in provider when no configured external provider exists.
  const configuredPlatform = await db.aiProvider.findMany({ where: { category } })
  if (configuredPlatform.some((row) => row.apiKey && !isPlaceholderKey(row.apiKey))) return null

  // Fallback: for ALL categories, try z-ai-sdk (no API key required).
  const zAiPreset = PROVIDER_PRESETS[category]?.find((p) => p.provider === 'z-ai-sdk')
  if (zAiPreset) {
    return {
      category,
      provider: 'z-ai-sdk',
      name: zAiPreset.name,
      apiKey: '',  // No key needed
      baseUrl: zAiPreset.defaultBaseUrl,
      model: zAiPreset.defaultModel,
      isActive: true,
    }
  }

  return null
}

/**
 * Check if a global (admin) default provider is active for a category.
 * Used to inform non-admin users that they can use the platform default.
 */
export async function hasGlobalDefaultProvider(category: AiCategory): Promise<boolean> {
  const provider = await getActiveProvider(category)
  return provider !== null
}

/**
 * Load the active provider config for a given category, with per-user override.
 * Resolution order:
 *   1. UserProvider (isActive=true) with non-empty apiKey → use user's own key
 *   2. If UserProvider exists but apiKey is empty → skip, fall through
 *   3. getActiveProvider() → AiProvider DB + env var fallback (platform default)
 *
 * This ensures:
 *   - Users with their own key always use it (priority)
 *   - Users without their own key automatically use the platform default
 *   - Platform API keys are NEVER leaked through the UserProvider path
 */
export async function getActiveProviderForUser(category: AiCategory, userId?: string): Promise<ProviderConfig | null> {
  if (userId) {
    const userProvider = await db.userProvider.findFirst({
      where: { userId, category, isActive: true },
    })
    if (userProvider && userProvider.apiKey && !isPlaceholderKey(userProvider.apiKey)) {
      const preset = PROVIDER_PRESETS[category]?.find((p) => p.provider === userProvider.provider)
      return {
        category,
        provider: userProvider.provider,
        name: preset?.name ?? userProvider.provider,
        apiKey: userProvider.apiKey,
        baseUrl: userProvider.baseUrl || preset?.defaultBaseUrl || '',
        model: resolveModel(userProvider.provider, userProvider.model, preset),
        isActive: true,
        imageUnitPrice: userProvider.imageUnitPrice,
        imagePriceCurrency: userProvider.imagePriceCurrency,
      }
    }
    // Empty-key active row = the user's persisted Models choice of a platform
    // provider. Honor that provider/model instead of silently falling back to
    // whichever platform provider happens to be active (the 403 root cause).
    if (userProvider?.provider) {
      const selected = await resolvePlatformProvider(category, userProvider.provider, userProvider.model || undefined, userId)
      if (selected) return selected
      throw selectionError(category, userProvider.provider, userProvider.model)
    }
    // A provider is configured once per provider/category row, while its
    // enabled models may serve several categories. Honor a matching model
    // saved on any row before falling back to the builtin provider.
    const crossCategory = await db.userProvider.findMany({ where: { userId } }) as any[]
    const crossOwner = crossCategory.find((r) => r.apiKey && !isPlaceholderKey(r.apiKey) &&
      (r.model && modelCapability(r.model) === category || parseEnabledModelIds(r.models, category).length > 0))
    if (crossOwner) {
      const model = crossOwner.model && modelCapability(crossOwner.model) === category
        ? crossOwner.model
        : parseEnabledModelIds(crossOwner.models, category)[0]
      return userProviderConfig(category, crossOwner, model)
    }
    // A saved personal provider is a real configuration, even if it is no
    // longer active. Do not disguise a missing Models choice with the builtin.
    const configuredUserProvider = await db.userProvider.findFirst({ where: { userId, category, apiKey: { not: '' } } })
    if (configuredUserProvider && !isPlaceholderKey(configuredUserProvider.apiKey)) {
      const platform = await getActiveProvider(category)
      if (platform) return platform
      throw new Error(`已配置${category}供应商，请前往设置 → Models 选择可用模型。`)
    }
  }
  return getActiveProvider(category)
}

/**
 * Resolve a platform (AiProvider) record by slug for an explicit selection.
 * A non-admin may only spend the platform key of the currently active
 * provider; an admin may select any configured platform provider (that is
 * what Settings -> Models lists for them). Env-var keys count as configured.
 */
async function resolvePlatformProvider(category: AiCategory, providerSlug: string, model: string | undefined, userId?: string): Promise<ProviderConfig | null> {
  const categoryGlobal = await db.aiProvider.findUnique({ where: { category_provider: { category, provider: providerSlug } } }) as any
  const globals = categoryGlobal ? [categoryGlobal] : await db.aiProvider.findMany({ where: { provider: providerSlug } }) as any[]
  const global = categoryGlobal || globals.find((row) => row.model === model || parseEnabledModelIds(row.models).includes(model || '')) || globals[0]
  const preset = PROVIDER_PRESETS[category]?.find((p) => p.provider === providerSlug)
  const dbKey = global && !isPlaceholderKey(global.apiKey) ? global.apiKey : ''
  const envKey = preset?.envKey ? (process.env[preset.envKey] || process.env[preset.envKey.toLowerCase()] || '') : ''
  const key = dbKey || (isPlaceholderKey(envKey) ? '' : envKey)
  const noKey = providerSlug === 'z-ai-sdk' || providerSlug === 'edge-tts'
  if (!key && !noKey) return null
  if (!global?.isActive) {
    const user = userId ? await db.user.findUnique({ where: { id: userId }, select: { role: true } }).catch(() => null) : null
    if (user?.role !== 'admin') return null
  }
  return {
    category,
    provider: providerSlug,
    name: global?.name || preset?.name || providerSlug,
    apiKey: key,
    baseUrl: global?.baseUrl || preset?.defaultBaseUrl || '',
    model: model || resolveModel(providerSlug, global?.model || '', preset),
    isActive: true,
    protocol: global?.protocol || undefined,
    models: global?.models,
    imageUnitPrice: global?.imageUnitPrice,
    imagePriceCurrency: global?.imagePriceCurrency,
  }
}

function selectionError(category: AiCategory, provider?: string, model?: string): Error {
  const label = [provider, model].filter(Boolean).join(' · ')
  return new Error(`所选${category}模型${label ? `「${label}」` : ''}不可用（供应商已删除、Key 缺失或无权限使用），请前往设置 → Models 重新选择或补全配置。`)
}

/** Resolve the provider explicitly chosen in Models/project config. */
export async function getProviderForUserSelection(category: AiCategory, selection: { provider?: string; model?: string }, userId?: string): Promise<ProviderConfig | null> {
  if (!selection.provider) {
    const active = await getActiveProviderForUser(category, userId)
    if (!selection.model || !active || active.model === selection.model) {
      return active && selection.model ? { ...active, model: selection.model } : active
    }
    if (parseEnabledModelIds(active.models).includes(selection.model)) {
      return { ...active, model: selection.model }
    }
    // Bare model id (legacy lock): route to the provider that actually has
    // this model enabled instead of cross-sending it to the active provider.
    if (userId) {
      const own = await db.userProvider.findMany({ where: { userId } }) as any[]
      const owner = own.find((r) => r.apiKey && !isPlaceholderKey(r.apiKey) && (r.model === selection.model || parseEnabledModelIds(r.models).includes(selection.model!)))
      if (owner) return userProviderConfig(category, owner, selection.model)
    }
    const platform = await db.aiProvider.findMany({}) as any[]
    const owner = platform.find((r) => r.model === selection.model || parseEnabledModelIds(r.models).includes(selection.model!))
    if (owner) {
      const resolved = await resolvePlatformProvider(category, owner.provider, selection.model, userId)
      if (resolved) return resolved
    }
    // Unknown to every enabled list (agent config / connection test): honor
    // it on an external active provider as before. Never route an unknown
    // model through a builtin provider that does not require a key.
    if (!active) throw selectionError(category, undefined, selection.model)
    if (active.provider === 'z-ai-sdk' || active.provider === 'edge-tts') {
      throw new Error(`无法确认模型「${selection.model}」所属供应商，已停止使用内置供应商发送。请前往设置 → Models 重新选择模型。`)
    }
    return { ...active, model: selection.model }
  }
  if (userId) {
    // Supplier added once under another category row still owns the key.
    const up = (await db.userProvider.findUnique({ where: { userId_category_provider: { userId, category, provider: selection.provider } } })
      ?? await db.userProvider.findFirst({ where: { userId, provider: selection.provider, apiKey: { not: '' } } })) as any
    if (up?.apiKey && !isPlaceholderKey(up.apiKey)) {
      const preset = PROVIDER_PRESETS[category]?.find((p) => p.provider === up.provider)
      return { category, provider: up.provider, name: up.name || preset?.name || up.provider, apiKey: up.apiKey, baseUrl: up.baseUrl || preset?.defaultBaseUrl || '', model: selection.model || resolveModel(up.provider, up.model, preset), isActive: true, protocol: up.protocol || undefined, models: up.models, imageUnitPrice: up.imageUnitPrice, imagePriceCurrency: up.imagePriceCurrency }
    }
  }
  const resolved = await resolvePlatformProvider(category, selection.provider, selection.model, userId)
  if (resolved) return resolved
  throw selectionError(category, selection.provider, selection.model)
}

/** The shared resolution path used by generation clients and image cost estimates. */
export async function resolveProviderForGeneration(
  category: AiCategory,
  options: { userId?: string; episodeId?: string; dramaId?: string; selection?: { provider?: string; model?: string } } = {},
): Promise<ProviderConfig | null> {
  let episodeLock: unknown
  let projectLock: unknown
  let dramaId = options.dramaId
  if (options.episodeId) {
    const episode = await db.episode.findUnique({
      where: { id: options.episodeId },
      select: { lockedConfig: true, dramaId: true, drama: { select: { defaultLockedConfig: true } } },
    }) as any
    if (episode) {
      episodeLock = episode.lockedConfig
      dramaId = episode.dramaId
      projectLock = episode.drama?.defaultLockedConfig
    }
  }
  if (!projectLock && dramaId) {
    const drama = await db.drama.findUnique({ where: { id: dramaId }, select: { defaultLockedConfig: true } }) as any
    projectLock = drama?.defaultLockedConfig
  }
  const context = generationContext.getStore()
  const selected = selectGenerationModel(
    category,
    episodeLock,
    projectLock,
    context?.selection ? JSON.stringify({ [category]: context.selection.provider ? `${context.selection.provider}::${context.selection.model || ''}` : context.selection.model }) : undefined,
    options.selection,
  )
  if (selected.provider || selected.model) {
    const provider = await getProviderForUserSelection(category, selected, options.userId)
    if (!provider) throw selectionError(category, selected.provider, selected.model)
    return provider
  }
  return getActiveProviderForUser(category, options.userId)
}

export async function getGenerationProvider(category: AiCategory, userId?: string, selection?: { provider?: string; model?: string }): Promise<ProviderConfig | null> {
  const context = generationContext.getStore()
  if (context?.resolved?.[category]) return context.resolved[category] as ProviderConfig
  const provider = await resolveProviderForGeneration(category, {
    userId,
    episodeId: context?.episodeId,
    dramaId: context?.dramaId,
    selection,
  })
  if (context && provider) {
    context.resolved ??= {}
    context.resolved[category] = provider
  }
  return provider
}

function modelCapability(id: string): AiCategory {
  const lower = id.toLowerCase()
  if (/image|flux|stable-diffusion|dall-e|nano-banana/.test(lower)) return 'image'
  if (/video|veo|sora|kling|runway|hailuo/.test(lower)) return 'video'
  if (/tts|speech|voice|audio/.test(lower)) return 'tts'
  return 'llm'
}

function parseEnabledModelIds(models: string | null | undefined, category?: AiCategory): string[] {
  if (!models) return []
  try {
    const parsed = JSON.parse(models)
    return Array.isArray(parsed) ? parsed.filter((m: any) => m?.enabled && typeof m?.id === 'string' && (!category || m.capabilities?.includes(category) || (!m.capabilities && modelCapability(m.id) === category))).map((m: any) => m.id) : []
  } catch { return [] }
}

function userProviderConfig(category: AiCategory, row: any, model?: string): ProviderConfig {
  const preset = PROVIDER_PRESETS[category]?.find((p) => p.provider === row.provider)
  return { category, provider: row.provider, name: row.name || preset?.name || row.provider, apiKey: row.apiKey, baseUrl: row.baseUrl || preset?.defaultBaseUrl || '', model: model || resolveModel(row.provider, row.model || '', preset), isActive: true, protocol: row.protocol || undefined, models: row.models, imageUnitPrice: row.imageUnitPrice, imagePriceCurrency: row.imagePriceCurrency }
}

/**
 * Get all provider configs for a category (for settings UI).
 */
export async function getAllProviders(category: AiCategory): Promise<ProviderConfig[]> {
  const dbProviders = await db.aiProvider.findMany({
    where: { category },
    orderBy: { sort: 'asc' },
  })

  // Merge with presets
  const presets = PROVIDER_PRESETS[category]
  const result: ProviderConfig[] = []

  for (const preset of presets) {
    const existing = dbProviders.find((p) => p.provider === preset.provider)
    // Use || instead of ?? because Prisma stores '' (empty string) not null
    // ?? treats '' as a real value and won't fall back to preset defaults
    // Support both uppercase and lowercase env var names
    const envApiKey = (() => {
      if (!preset.envKey) return ''
      const val = process.env[preset.envKey] || process.env[preset.envKey.toLowerCase()] || process.env[preset.envKey.toUpperCase()]
      if (val) return val
      // Fallback: try OpenRouter_API_KEY for openrouter provider
      if (preset.provider === 'openrouter' && process.env['OpenRouter_API_KEY']) {
        return process.env['OpenRouter_API_KEY']
      }
      // Fallback: try SENSENOVA_KEY for sensenova provider (legacy env var name)
      if (preset.provider === 'sensenova' && process.env['SENSENOVA_KEY']) {
        return process.env['SENSENOVA_KEY']
      }
      // Fallback: try MIMO_API_KEY for mimo provider (case-insensitive)
      if (preset.provider === 'mimo' && process.env['MIMO_API_KEY']) {
        return process.env['MIMO_API_KEY']
      }
      return ''
    })()
    result.push({
      category,
      provider: preset.provider,
      name: existing?.name || preset.name,
      apiKey: existing?.apiKey || envApiKey,
      baseUrl: existing?.baseUrl || preset.defaultBaseUrl,
      model: existing?.model || preset.defaultModel,
      isActive: existing?.isActive ?? false,
      protocol: (existing as typeof existing & {protocol?:string|null})?.protocol || undefined,
      models: (existing as typeof existing & {models?:string|null})?.models,
    })
  }

  // Add any custom DB providers not in presets
  for (const dbP of dbProviders) {
    if (!presets.some((p) => p.provider === dbP.provider)) {
      result.push({
        category,
        provider: dbP.provider,
        name: dbP.name,
        apiKey: dbP.apiKey,
        baseUrl: dbP.baseUrl,
        model: dbP.model,
        isActive: dbP.isActive,
        protocol: (dbP as typeof dbP & {protocol?:string|null}).protocol || undefined,
        models: (dbP as typeof dbP & {models?:string|null}).models,
      })
    }
  }

  return result
}

/**
 * Save provider config to DB (upsert).
 */
export async function saveProviderConfig(config: ProviderConfig): Promise<void> {
  await db.aiProvider.upsert({
    where: {
      category_provider: {
        category: config.category,
        provider: config.provider,
      },
    },
    create: {
      category: config.category,
      provider: config.provider,
      name: config.name,
      apiKey: config.apiKey,
      baseUrl: config.baseUrl,
      model: config.model,
      isActive: config.isActive,
      imageUnitPrice: config.imageUnitPrice ?? null,
      imagePriceCurrency: config.imagePriceCurrency ?? '¥',
    },
    update: {
      name: config.name,
      apiKey: config.apiKey,
      baseUrl: config.baseUrl,
      model: config.model,
      isActive: config.isActive,
      imageUnitPrice: config.imageUnitPrice,
      imagePriceCurrency: config.imagePriceCurrency,
    },
  })
}

/**
 * Get existing provider config from DB (for merge during save).
 * Returns null if not found in DB.
 */
export async function getExistingProviderConfig(
  category: AiCategory,
  provider: string
): Promise<ProviderConfig | null> {
  const dbProvider = await db.aiProvider.findUnique({
    where: {
      category_provider: { category, provider },
    },
  })
  if (!dbProvider) return null
  return {
    category,
    provider: dbProvider.provider,
    name: dbProvider.name,
    apiKey: dbProvider.apiKey,
    baseUrl: dbProvider.baseUrl,
    model: dbProvider.model,
    isActive: dbProvider.isActive,
    imageUnitPrice: dbProvider.imageUnitPrice,
    imagePriceCurrency: dbProvider.imagePriceCurrency,
  }
}

/**
 * Set only one active provider per category (deactivate others).
 */
export async function setActiveProvider(category: AiCategory, provider: string): Promise<void> {
  await db.$transaction([
    db.aiProvider.updateMany({
      where: { category },
      data: { isActive: false },
    }),
    db.aiProvider.upsert({
      where: {
        category_provider: {
          category,
          provider,
        },
      },
      create: {
        category,
        provider,
        name: PROVIDER_PRESETS[category]?.find((p) => p.provider === provider)?.name || provider,
        apiKey: '',
        baseUrl: PROVIDER_PRESETS[category]?.find((p) => p.provider === provider)?.defaultBaseUrl || '',
        model: PROVIDER_PRESETS[category]?.find((p) => p.provider === provider)?.defaultModel || '',
        isActive: true,
      },
      update: {
        isActive: true,
      },
    }),
  ])
}

/**
 * Auto-initialize default providers from environment variables.
 * Called on first deployment or when no providers are configured.
 * Only activates providers that have API keys available (from DB or env vars).
 */
export async function autoInitProviders(): Promise<string[]> {
  const initialized: string[] = []

  // Check if any LLM provider is already active in DB
  const activeLlm = await db.aiProvider.findFirst({
    where: { category: 'llm', isActive: true },
  })

  // If no LLM is active, auto-configure from env var
  if (!activeLlm) {
    // Try SenseNova first (商汤日日新 — DeepSeek V4 Flash 限时免费)
    const sensenovaKey = process.env.SENSENOVA_KEY || process.env.sensenova_key || ''
    const sensenovaPreset = PROVIDER_PRESETS.llm.find((p) => p.provider === 'sensenova')

    if (sensenovaPreset && sensenovaKey) {
      await saveProviderConfig({
        category: 'llm',
        provider: 'sensenova',
        name: sensenovaPreset.name,
        apiKey: sensenovaKey,
        baseUrl: sensenovaPreset.defaultBaseUrl,
        model: sensenovaPreset.defaultModel,
        isActive: true,
      })
      initialized.push(`llm:sensenova (${sensenovaPreset.name})`)
    } else {
      // Fallback: try OpenRouter
      const openrouterKey = process.env.OPENROUTER_API_KEY || process.env.OpenRouter_API_KEY || ''
      const preset = PROVIDER_PRESETS.llm.find((p) => p.provider === 'openrouter')

      if (preset && openrouterKey) {
        await saveProviderConfig({
          category: 'llm',
          provider: 'openrouter',
          name: preset.name,
          apiKey: openrouterKey,
          baseUrl: preset.defaultBaseUrl,
          model: preset.defaultModel,
          isActive: true,
        })
        initialized.push(`llm:openrouter (${preset.name})`)
      }
    }
  }

  // Auto-init other categories if no active provider exists and env keys are set
  const otherCategories: AiCategory[] = ['image', 'video', 'tts']
  for (const cat of otherCategories) {
    const activeCat = await db.aiProvider.findFirst({
      where: { category: cat, isActive: true },
    })
    if (activeCat) continue

    // Check each preset for this category
    for (const preset of PROVIDER_PRESETS[cat]) {
      if (preset.envKey && process.env[preset.envKey]) {
        await saveProviderConfig({
          category: cat,
          provider: preset.provider,
          name: preset.name,
          apiKey: process.env[preset.envKey]!,
          baseUrl: preset.defaultBaseUrl,
          model: preset.defaultModel,
          isActive: true,
        })
        initialized.push(`${cat}:${preset.provider} (${preset.name})`)
        break // Only activate the first one with an env key
      }
    }
  }

  return initialized
}

