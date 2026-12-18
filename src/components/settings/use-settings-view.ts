import { useEffect, useState, useCallback, useRef } from 'react'
import { useTranslations } from 'next-intl'
import { useAppStore } from '@/lib/store'
import { api, type ProviderConfig, type AiCategory, type ProviderPreset } from '@/lib/api'
import { capabilityForModelId, decodeModelSelection, enabledModelsForCapability, encodeModelSelection, humanizeDiscoverError, mergeDiscoveredModels, parseStoredModels, type ProviderModelEntry } from '@/lib/provider-models'
import { PROVIDER_PRESETS, SUPPLIER_PRESETS } from '@/lib/provider-presets'
import { inferModelType } from '@/lib/model-type-detection'
import { useToast } from '@/hooks/use-toast'
import type { AgentInfo } from './shared'

export function useSettingsView() {
  const { navigateToProjects, workspaceModels, setWorkspaceModel } = useAppStore()
  const { toast } = useToast()
  const ts = useTranslations('settings')
  const tc = useTranslations('common')

  // Admin state — determined by API response
  const [isAdmin, setIsAdmin] = useState(false)

  // Provider data from API
  const [providersData, setProvidersData] = useState<Record<AiCategory, ProviderConfig[]>>({
    llm: [],
    image: [],
    video: [],
    tts: [],
  })
  const [presetsData, setPresetsData] = useState<Record<AiCategory, ProviderPreset[]>>({
    llm: [],
    image: [],
    video: [],
    tts: [],
  })

  // User provider data (per-user API key overrides)
  const [userProvidersData, setUserProvidersData] = useState<Record<string, ProviderConfig[]>>({
    llm: [],
    image: [],
    video: [],
    tts: [],
  })

  // Whether a platform default provider exists for each category
  const [hasDefaultData, setHasDefaultData] = useState<Record<string, boolean>>({
    llm: false,
    image: false,
    video: false,
    tts: false,
  })

  // Loading / saving / testing states
  const [loading, setLoading] = useState(true)
  const [savingProvider, setSavingProvider] = useState<string | null>(null)
  const [savingUserProvider, setSavingUserProvider] = useState<string | null>(null)
  const [testingCategory, setTestingCategory] = useState<AiCategory | null>(null)
  const [testResults, setTestResults] = useState<
    Record<AiCategory, { success: boolean; provider?: string; model?: string; error?: string; responsePreview?: string } | null>
  >({ llm: null, image: null, video: null, tts: null })

  // Agent config data
  const [agentsList, setAgentsList] = useState<AgentInfo[]>([])
  const [agentSaving, setAgentSaving] = useState<string | null>(null)

  // Active tab
  const [activeTab, setActiveTab] = useState<string>('llm')

  // ============================================================
  // 3-column layout state
  // ============================================================
  // Left-sidebar navigation entry — 'providers' uses the 3-column
  // layout (sidebar + provider list + detail). Other entries
  // (agents, models, usage, apikeys, about) reuse the legacy
  // Tabs layout in the right column.
  type SettingsTab = 'providers' | 'agents' | 'models' | 'usage' | 'apikeys' | 'about'
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('providers')
  // Key of the currently selected provider in the middle column.
  // Format: `${category}:${provider}` (e.g. "llm:openai").
  const [selectedProviderKey, setSelectedProviderKey] = useState<string | null>(null)
  // True when the right panel is showing the edit form for a provider
  const [editingProvider, setEditingProvider] = useState(false)
  // True when the right panel is showing the "Add Custom Provider" form
  const [addingCustom, setAddingCustom] = useState(false)
  // Models discovered from the provider's /models endpoint (edit mode)
  // type is editable by the user — they can override the auto-detected type
  const [discoveredModels, setDiscoveredModels] = useState<ProviderModelEntry[]>([])
  const [manualModelId, setManualModelId] = useState('')
  const [manualModelCapability, setManualModelCapability] = useState<'llm'|'image'|'video'|'tts'>('llm')
  const [discovering, setDiscovering] = useState(false)
  const [discoverError, setDiscoverError] = useState<string | null>(null)
  // Edit form state
  const [editName, setEditName] = useState('')
  const [editBaseUrl, setEditBaseUrl] = useState('')
  const [editApiKey, setEditApiKey] = useState('')
  const [editShowKey, setEditShowKey] = useState(false)
  const [editProtocol, setEditProtocol] = useState<'openai' | 'anthropic' | 'custom'>('openai')
  const [editModel, setEditModel] = useState('')
  const [testingCustom, setTestingCustom] = useState(false)
  const [customTestResult, setCustomTestResult] = useState<{
    success: boolean
    message?: string
    error?: string
  } | null>(null)

  // Load settings from backend
  const loadSettings = async () => {
    setLoading(true)
    try {
      const data = await api.settings.get()
      setProvidersData(data.providers as Record<AiCategory, ProviderConfig[]>)
      setPresetsData(data.presets as Record<AiCategory, ProviderPreset[]>)
      setIsAdmin((data as any).isAdmin === true)
      if ((data as any).hasDefault) {
        setHasDefaultData((data as any).hasDefault as Record<string, boolean>)
      }
      const agents = await api.agents.list()
      setAgentsList(agents)
      const userProviders = await api.userProvider.get()
      setUserProvidersData(userProviders.providers as Record<string, ProviderConfig[]>)
    } catch (err) {
      toast({
        title: ts('loadSettingsFailed'),
        description: String(err),
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  // Load settings on mount
  useEffect(() => {
    loadSettings()
  }, [toast])

  // Update local providers data from API response
  const updateProvidersFromResponse = useCallback(
    (updated: Record<string, ProviderConfig[]>) => {
      setProvidersData(updated as Record<AiCategory, ProviderConfig[]>)
    },
    []
  )

  // Handle setting active provider
  const handleSetActive = useCallback(
    async (category: AiCategory, provider: string) => {
      try {
        const result = await api.settings.save({
          category,
          provider,
          isActive: true,
        })
        updateProvidersFromResponse(result.providers)

        // Also deactivate this admin's own UserProvider for the same category.
        // Otherwise UserProvider takes priority over AiProvider in
        // getActiveProviderForUser and the admin's platform switch silently
        // does not take effect (Script Workshop bug).
        try {
          const deactivateResult = await api.userProvider.deactivate(category)
          if (deactivateResult?.providers) {
            setUserProvidersData(
              deactivateResult.providers as Record<string, ProviderConfig[]>
            )
          }
        } catch {
          // Non-critical — admin may not have a UserProvider record for this category
        }

        toast({ title: ts('providerSwitched') })
      } catch (err) {
        toast({
          title: ts('switchFailed'),
          description: String(err),
          variant: 'destructive',
        })
      }
    },
    [toast, updateProvidersFromResponse, ts]
  )

  // Handle saving provider config
  const handleSaveProvider = useCallback(
    async (config: ProviderConfig) => {
      const key = `${config.category}-${config.provider}`
      setSavingProvider(key)
      try {
        const result = await api.settings.save({
          category: config.category,
          provider: config.provider,
          name: config.name,
          apiKey: config.apiKey,
          baseUrl: config.baseUrl,
          model: config.model,
          protocol: config.protocol,
          models: config.models,
          imageUnitPrice: config.imageUnitPrice,
          imagePriceCurrency: config.imagePriceCurrency,
          isActive: config.isActive,
        })
        updateProvidersFromResponse(result.providers)
        toast({ title: ts('configSaved') })
      } catch (err) {
        toast({
          title: ts('saveFailed'),
          description: String(err),
          variant: 'destructive',
        })
      } finally {
        setSavingProvider(null)
      }
    },
    [toast, updateProvidersFromResponse, ts]
  )

  // Handle saving user provider config
  const handleSaveUserProvider = useCallback(
    async (data: { category: string; provider: string; name?: string; apiKey: string; baseUrl?: string; model?: string; isActive?: boolean; protocol?: string; models?: string; imageUnitPrice?: number | null; imagePriceCurrency?: string }) => {
      const key = `${data.category}-${data.provider}`
      setSavingUserProvider(key)
      try {
        const result = await api.userProvider.save(data)
        setUserProvidersData(result.providers as Record<string, ProviderConfig[]>)
        toast({ title: ts('myConfigSaved') })
      } catch (err) {
        toast({
          title: ts('saveFailed'),
          description: String(err),
          variant: 'destructive',
        })
      } finally {
        setSavingUserProvider(null)
      }
    },
    [toast, ts]
  )

  const selectWorkspaceModel = useCallback(async (category: AiCategory, selection: string) => {
    const allRecords = [...Object.values(userProvidersData).flat(), ...Object.values(providersData).flat()]
    let normalized = selection
    const initiallyChosen = decodeModelSelection(selection)
    if (!initiallyChosen.provider && initiallyChosen.model) {
      const owner = enabledModelsForCapability(allRecords, category).find((item) => item.id === initiallyChosen.model)
      if (owner) normalized = encodeModelSelection(owner.provider, owner.id)
    }
    setWorkspaceModel(category, normalized)
    const chosen = decodeModelSelection(normalized)
    if (!chosen.provider || !chosen.model) return
    // A supplier is added once (one category row, e.g. llm) but its models
    // span capabilities. Look the record up across ALL categories, otherwise
    // picking its image/video/tts model silently saved nothing server-side
    // and generation fell back to the builtin provider.
    const allUser = Object.values(userProvidersData).flat()
    const userRecord = allUser.find((p) => p.provider === chosen.provider && p.apiKey)
      ?? allUser.find((p) => p.provider === chosen.provider)
    try {
      if (userRecord) {
        const result = await api.userProvider.save({ category, provider: chosen.provider, apiKey: userRecord.apiKey, baseUrl: userRecord.baseUrl, model: chosen.model, protocol: userRecord.protocol, models: userRecord.models, isActive: true })
        setUserProvidersData(result.providers as Record<string, ProviderConfig[]>)
      } else {
        const allGlobal = Object.values(providersData).flat()
        const globalRecord = allGlobal.find((p) => p.provider === chosen.provider)
        if (globalRecord) {
          const result = await api.userProvider.save({ category, provider: chosen.provider, apiKey: '', baseUrl: globalRecord.baseUrl, model: chosen.model, protocol: globalRecord.protocol, models: globalRecord.models, isActive: true })
          setUserProvidersData(result.providers as Record<string, ProviderConfig[]>)
        } else {
          toast({ title: ts('saveFailed'), description: '未找到该供应商配置，请先在 Providers 中添加。', variant: 'destructive' })
        }
      }
    } catch (err) {
      toast({ title: ts('saveFailed'), description: String(err), variant: 'destructive' })
    }
  }, [setWorkspaceModel, userProvidersData, providersData, setUserProvidersData, updateProvidersFromResponse, toast, ts])

  // One-time sync: selections made before cross-category saving existed live
  // only in localStorage; push them to the server so generation honors them.
  const syncedSelections = useRef(false)
  useEffect(() => {
    if (syncedSelections.current) return
    const loaded = Object.values(userProvidersData).flat().length + Object.values(providersData).flat().length
    if (!loaded) return
    syncedSelections.current = true
    ;(['llm', 'image', 'video', 'tts'] as AiCategory[]).forEach((cat) => {
      const sel = workspaceModels?.[cat]
      if (!sel) return
      const records = [...Object.values(userProvidersData).flat(), ...Object.values(providersData).flat()]
      let normalized = sel
      const bare = decodeModelSelection(sel)
      if (!bare.provider && bare.model) {
        const owner = enabledModelsForCapability(records, cat).find((item) => item.id === bare.model)
        if (!owner) return
        normalized = encodeModelSelection(owner.provider, owner.id)
      }
      const chosen = decodeModelSelection(normalized)
      const active = userProvidersData[cat]?.find((r) => r.isActive)
      if (active?.provider === chosen.provider && active?.model === chosen.model) return
      void selectWorkspaceModel(cat, normalized)
    })
  }, [userProvidersData, providersData, workspaceModels, selectWorkspaceModel])

  // Handle deleting user provider config
  const handleDeleteUserProvider = useCallback(
    async (data: { category: string; provider: string }) => {
      try {
        const result = await api.userProvider.delete(data)
        setUserProvidersData(result.providers as Record<string, ProviderConfig[]>)
        toast({ title: ts('myConfigDeleted') })
      } catch (err) {
        toast({
          title: ts('deleteFailed'),
          description: String(err),
          variant: 'destructive',
        })
      }
    },
    [toast, ts]
  )

  // Handle setting active user provider
  const handleSetActiveUserProvider = useCallback(
    async (category: string, provider: string) => {
      try {
        // Check if the user already has a config for this provider
        const existingProvider = userProvidersData[category]?.find((p) => p.provider === provider)
        if (existingProvider?.apiKey) {
          // User has a config with a key, just activate it
          const result = await api.userProvider.save({
            category,
            provider,
            apiKey: existingProvider.apiKey,
            baseUrl: existingProvider.baseUrl,
            model: existingProvider.model,
            isActive: true,
          })
          setUserProvidersData(result.providers as Record<string, ProviderConfig[]>)
          toast({ title: ts('myProviderSwitched') })
        } else {
          // No config yet, just toggle active state — user needs to input key first
          // Still deactivate other user providers in this category
          const currentActive = userProvidersData[category]?.find((p) => p.isActive)
          if (currentActive) {
            const result = await api.userProvider.save({
              category,
              provider: currentActive.provider,
              apiKey: currentActive.apiKey,
              baseUrl: currentActive.baseUrl,
              model: currentActive.model,
              isActive: false,
            })
            setUserProvidersData(result.providers as Record<string, ProviderConfig[]>)
          }
          toast({ title: ts('enterApiKeyFirst'), description: ts('enterApiKeyDesc') })
        }
      } catch (err) {
        toast({
          title: ts('switchFailed'),
          description: String(err),
          variant: 'destructive',
        })
      }
    },
    [toast, userProvidersData, ts]
  )

  // Handle saving agent config
  const handleSaveAgent = useCallback(
    async (agentType: string, config: Partial<AgentInfo['config']>) => {
      setAgentSaving(agentType)
      try {
        // Coerce null model back to undefined — the API client types
        // expect `model?: string` (Prisma treats null/undefined the same
        // for optional fields, but the TS contract here is `string | undefined`).
        const { model, ...rest } = config
        const result = await api.agents.update(agentType, {
          ...rest,
          model: model || undefined,
        })
        setAgentsList((prev) =>
          prev.map((a) =>
            a.agentType === agentType
              ? { ...a, config: result.config }
              : a
          )
        )
        toast({ title: ts('agentConfigSaved') })
      } catch (err) {
        toast({
          title: ts('agentConfigSaveFailed'),
          description: String(err),
          variant: 'destructive',
        })
      } finally {
        setAgentSaving(null)
      }
    },
    [toast, ts]
  )

  // Handle test connection
  const handleTestConnection = useCallback(
    async (
      category: AiCategory,
      provider?: string,
      apiKey?: string,
      baseUrl?: string,
      model?: string
    ) => {
      // If called from CategoryPanel's global test button (no provider specified)
      if (!provider) {
        setTestingCategory(category)
        setTestResults((prev) => ({ ...prev, [category]: null }))
        try {
          const activeProvider = providersData[category]?.find((p) => p.isActive)
          const result = await api.ai.testConnection(category, activeProvider?.model)
          setTestResults((prev) => ({ ...prev, [category]: result }))
          if (result.success) {
            toast({
              title: ts('connectionSuccess'),
              description: result.model ? `${ts('modelLabel')}: ${result.model}` : undefined,
            })
          } else {
            toast({
              title: ts('connectionFailed'),
              description: result.error,
              variant: 'destructive',
            })
          }
        } catch (err) {
          const errorResult = {
            success: false as const,
            error: String(err),
          }
          setTestResults((prev) => ({ ...prev, [category]: errorResult }))
          toast({
            title: ts('connectionFailed'),
            description: String(err),
            variant: 'destructive',
          })
        } finally {
          setTestingCategory(null)
        }
        return null
      }

      // Called from ProviderCard's test button — the ProviderCard handles its own result display
      // We just proxy to the API here
      try {
        const result = await api.ai.testConnection(category, model, {
          provider,
          apiKey,
          baseUrl,
        })
        return result
      } catch (err) {
        return {
          success: false as const,
          error: String(err),
        }
      }
    },
    [toast, providersData, ts]
  )

  // ============================================================
  // 3-column layout handlers
  // ============================================================

  // Determine the status of a preset provider (for the middle column dot)
  function getPresetStatus(category: AiCategory, provider: string): 'connected' | 'has-key' | 'unconfigured' {
    const platformProvider = providersData[category]?.find((p) => p.provider === provider && p.isActive)
    const platformHasAny = providersData[category]?.some((p) => p.provider === provider && p.apiKey)
    const userProvider = userProvidersData[category]?.find((p) => p.provider === provider)
    const userHasKey = Boolean(userProvider?.apiKey)
    if (platformProvider?.apiKey || userHasKey) return 'connected'
    if (platformHasAny) return 'has-key'
    return 'unconfigured'
  }

  // Enter edit mode for the currently selected provider.
  // Pre-fills the edit form with the provider's existing config.
  function handleEditProvider() {
    if (!selectedProviderKey) return
    const [category, provider] = selectedProviderKey.split(':') as [AiCategory, string]
    const preset = PROVIDER_PRESETS[category]?.find((p) => p.provider === provider)
    // Supplier presets (e.g. GrooRoute) prefill Protocol/Base URL; user only fills the Key
    const supplierPreset = SUPPLIER_PRESETS.find((p) => p.provider === provider)
    const platformProvider = providersData[category]?.find((p) => p.provider === provider)
    // A supplier may be saved under several capability categories (fan-out);
    // find any saved record for it, preferring one that carries a model list
    const userRecords = Object.values(userProvidersData).flat().filter((p) => p.provider === provider)
    const userProvider = userRecords.find((p) => p.models) || userProvidersData[category]?.find((p) => p.provider === provider) || userRecords[0]

    // Use userProvider's saved name, fall back to preset/platform name
    setEditName(userProvider?.name || supplierPreset?.name || preset?.name || platformProvider?.name || provider)
    setEditBaseUrl(userProvider?.baseUrl || platformProvider?.baseUrl || supplierPreset?.defaultBaseUrl || preset?.defaultBaseUrl || '')
    // Don't pre-fill API key — backend masks it. User can re-enter if needed.
    setEditApiKey('')
    setEditProtocol((userProvider?.protocol || platformProvider?.protocol || supplierPreset?.protocol || (provider === 'anthropic' ? 'anthropic' : 'openai')) as 'openai'|'anthropic'|'custom')
    setEditModel(userProvider?.model || platformProvider?.model || preset?.defaultModel || '')
    const saved = userProvider?.models ? userProvider : platformProvider?.models ? platformProvider : userProvider || platformProvider
    setDiscoveredModels(parseStoredModels(saved?.models))
    setDiscoverError(null)
    setCustomTestResult(null)
    setEditingProvider(true)
    setAddingCustom(false)
  }

  // Enter "Add Custom Provider" mode
  function handleAddCustom() {
    setEditName('')
    setEditBaseUrl('')
    setEditApiKey('')
    setEditShowKey(false)
    setEditProtocol('openai')
    setEditModel('')
    setDiscoveredModels([])
    setDiscoverError(null)
    setCustomTestResult(null)
    setAddingCustom(true)
    setEditingProvider(false)
    setSelectedProviderKey(null)
  }

  // Cancel edit / add mode
  function handleCancelEdit() {
    setEditingProvider(false)
    setAddingCustom(false)
    setDiscoveredModels([])
    setDiscoverError(null)
    setCustomTestResult(null)
  }

  // Discover models from the provider's /models endpoint
  async function handleDiscoverModels() {
    if (!editBaseUrl || !editApiKey) {
      setDiscoverError('请填写 Base URL 和 API Key 后再发现模型')
      return
    }
    setDiscovering(true)
    setDiscoverError(null)
    try {
      const result = await api.settings.discoverModels(editBaseUrl, editApiKey, editProtocol)
      // Ensure each model has typeLabel — fall back to inferModelType if API didn't return it
      setDiscoveredModels(prev => mergeDiscoveredModels(prev, result.models))
      if (result.models.length === 0) {
        setDiscoverError('未发现可用模型，请检查 Base URL 和 API Key')
      }
    } catch (err) {
      setDiscoverError(humanizeDiscoverError(err))
    } finally {
      setDiscovering(false)
    }
  }

  // Update a discovered model's type (user can override auto-detected type)
  function handleModelTypeChange(modelId: string, newType: string) {
    setDiscoveredModels(prev =>
      prev.map(m =>
        m.id === modelId
          ? { ...m, capabilities: [newType as ProviderModelEntry['capabilities'][number]] }
          : m
      )
    )
  }

  function handleAddManualModel() {
    const id = manualModelId.trim()
    if (!id || discoveredModels.some(m => m.id === id)) return
    setDiscoveredModels(prev => [...prev, { id, name:id, capabilities:[manualModelCapability], enabled:true }])
    setManualModelId('')
  }
  function handleModelEnabledChange(modelId: string, enabled: boolean) { setDiscoveredModels(prev => prev.map(m => m.id === modelId ? {...m, enabled} : m)) }

  // Test custom provider connection
  async function handleTestCustomConnection() {
    if (!editBaseUrl || !editApiKey) {
      setCustomTestResult({ success: false, error: '请填写 Base URL 和 API Key' })
      return
    }
    setTestingCustom(true)
    setCustomTestResult(null)
    try {
      const result = await api.settings.testConnection(
        editBaseUrl,
        editApiKey,
        editModel || undefined,
        editProtocol,
        discoveredModels.length > 0 ? discoveredModels.map(m=>({id:m.id,type:m.capabilities[0]})) : undefined
      )
      setCustomTestResult({
        success: result.success,
        message: result.message,
        error: result.error,
      })
    } catch (err) {
      setCustomTestResult({
        success: false,
        error: err instanceof Error ? err.message : String(err),
      })
    } finally {
      setTestingCustom(false)
    }
  }

  // Save custom provider — saves as a user provider
  // Determine category from the first discovered model's type, or default to 'llm'
  async function handleSaveCustom() {
    if (!editName.trim() || !editApiKey.trim()) {
      toast({
        title: ts('saveFailed'),
        description: '请填写名称和 API Key',
        variant: 'destructive',
      })
      return
    }

    // Determine category from discovered models
    // If any discovered model is image type → save as 'image'
    // If any is video type → save as 'video'
    // If any is tts type → save as 'tts'
    // Default: 'llm'
    const enabled = discoveredModels.filter(m=>m.enabled)

    // Use the provider name as a slug for the provider field
    // For custom providers, use the name directly as provider identifier
    const provider = editingProvider && selectedProviderKey
      ? selectedProviderKey.split(':')[1]
      : editName.trim().toLowerCase().replace(/[^a-z0-9]/g, '-').slice(0, 30)

    // Determine the model to save — use first discovered text model, or editModel, or first model
    const modelToSave = editModel || enabled[0]?.id || ''

    try {
      const categories = [...new Set(enabled.flatMap(m=>m.capabilities))] as AiCategory[]
      const targets = categories.length ? categories : ['llm' as AiCategory]
      let result: Awaited<ReturnType<typeof api.userProvider.save>> | undefined
      for (const category of targets) result = await api.userProvider.save({
        category,
        provider,
        name: editName,
        apiKey: editApiKey,
        baseUrl: editBaseUrl,
        model: enabled.find(m=>m.capabilities.includes(category))?.id || modelToSave,
        protocol: editProtocol,
        models: JSON.stringify(discoveredModels),
        isActive: true, // Auto-activate so it's immediately usable
      })
      if (!result) return
      setUserProvidersData(result.providers as Record<string, ProviderConfig[]>)

      // Also reload full settings so presets/providers list is fresh
      await loadSettings()

      toast({ title: '保存成功', description: `供应商 ${editName} 已保存并激活` })
      setSelectedProviderKey(`${targets[0]}:${provider}`)
      handleCancelEdit()
    } catch (err) {
      toast({
        title: ts('saveFailed'),
        description: String(err),
        variant: 'destructive',
      })
    }
  }


  return {
    navigateToProjects, workspaceModels, setWorkspaceModel, selectWorkspaceModel, toast, ts, tc,
    isAdmin, setIsAdmin, providersData, setProvidersData, presetsData, setPresetsData,
    userProvidersData, setUserProvidersData, hasDefaultData, setHasDefaultData, loading,
    setLoading, savingProvider, setSavingProvider, savingUserProvider, setSavingUserProvider,
    testingCategory, setTestingCategory, testResults, setTestResults, agentsList, setAgentsList,
    agentSaving, setAgentSaving, activeTab, setActiveTab, settingsTab, setSettingsTab,
    selectedProviderKey, setSelectedProviderKey, editingProvider, setEditingProvider,
    addingCustom, setAddingCustom, discoveredModels, setDiscoveredModels, discovering,
    setDiscovering, discoverError, setDiscoverError, editName, setEditName, editBaseUrl,
    setEditBaseUrl, editApiKey, setEditApiKey, editShowKey, setEditShowKey, editProtocol,
    setEditProtocol, editModel, setEditModel, testingCustom, setTestingCustom, customTestResult,
    setCustomTestResult, loadSettings, updateProvidersFromResponse, handleSetActive,
    handleSaveProvider, handleSaveUserProvider, handleDeleteUserProvider,
    handleSetActiveUserProvider, handleSaveAgent, handleTestConnection, getPresetStatus,
    handleEditProvider, handleAddCustom, handleCancelEdit, handleDiscoverModels,
    handleModelTypeChange, handleModelEnabledChange, handleAddManualModel, manualModelId, setManualModelId, manualModelCapability, setManualModelCapability, handleTestCustomConnection, handleSaveCustom, PROVIDER_PRESETS,
  }
}
