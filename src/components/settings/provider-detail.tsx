'use client'

import { useEffect, useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useTranslations } from 'next-intl'
import { useAppStore } from '@/lib/store'
import { api, type ProviderConfig, type AiCategory, type ProviderPreset, type ModelOption } from '@/lib/api'
import { PROVIDER_PRESETS, SUPPLIER_PRESETS } from '@/lib/provider-presets'
import { humanizeDiscoverError, mergeDiscoveredModels, parseStoredModels, type ProviderModelEntry } from '@/lib/provider-models'
import { providerDetailActions } from '@/lib/provider-detail-actions'
import { inferModelType, getTypeTagColor } from '@/lib/model-type-detection'
import { useToast } from '@/hooks/use-toast'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Switch } from '@/components/ui/switch'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Textarea } from '@/components/ui/textarea'
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from '@/components/ui/collapsible'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { UserMenu } from '@/components/user-menu'
import { BudgetPanel } from '@/components/budget-panel'
import { PlatformConfig } from '@/components/publish/platform-config'
import {
  ArrowLeft,
  Settings,
  Key,
  Cpu,
  Save,
  Loader2,
  CheckCircle2,
  XCircle,
  Eye,
  EyeOff,
  Sparkles,
  ImageIcon,
  Film,
  Volume2,
  ChevronDown,
  ChevronUp,
  Copy,
  Info,
  Wifi,
  ListChecks,
  Zap,
  Star,
  Sparkle,
  Bot,
  RotateCcw,
  Wrench,
  Check,
  Trash2,
  User,
  Globe,
  Plug,
  Grid3x3,
  BarChart3,
  Plus,
  Pencil,
  Server,
  RefreshCw,
  ExternalLink,
} from 'lucide-react'

// ============================================================
// ProviderDetailView — detail panel for the selected provider
// Shows: provider name + status badge, connection info card,
// model list with type tags, edit/test/delete buttons.
// ============================================================

export function ProviderDetailView({
  providerKey,
  providersData,
  userProvidersData,
  presets,
  isAdmin,
  onSave,
  onEdit,
  onTest,
  onDelete,
  savingUserProvider,
}: {
  providerKey: string
  providersData: Record<AiCategory, ProviderConfig[]>
  userProvidersData: Record<string, ProviderConfig[]>
  presets: Record<AiCategory, ProviderPreset[]>
  isAdmin: boolean
  onSave: (data: { category: AiCategory; provider: string; name: string; apiKey: string; baseUrl: string; model: string; protocol: string; models?: string; imageUnitPrice?: number | null; imagePriceCurrency?: string }) => Promise<void>
  onEdit: () => void
  onTest: () => Promise<{ success: boolean; model?: string; error?: string; responsePreview?: string } | null>
  onDelete: () => Promise<void>
  savingUserProvider: string | null
}) {
  const ts = useTranslations('settings')
  const [category, provider] = providerKey.split(':') as [AiCategory, string]
  const preset = presets[category]?.find((p) => p.provider === provider)
  const supplierPreset = SUPPLIER_PRESETS.find((p) => p.provider === provider)
  const platformProvider = providersData[category]?.find((p) => p.provider === provider)
  const userRecords = Object.values(userProvidersData).flat().filter((p) => p.provider === provider)
  const userProvider = userRecords.find((p) => p.models) || userProvidersData[category]?.find((p) => p.provider === provider) || userRecords[0]
  const isActive = platformProvider?.isActive || userProvider?.isActive
  const isCustom = !preset && !supplierPreset
  const displayName = userProvider?.name ?? supplierPreset?.name ?? preset?.name ?? platformProvider?.name ?? provider

  // Status: connected (has key) / unconfigured
  const hasKey = Boolean(
    (platformProvider?.apiKey && !platformProvider.apiKey.startsWith('****')) ||
      userProvider?.apiKey
  )
  const isMaskedKey = (platformProvider?.apiKey ?? '').startsWith('****')
  const status: 'connected' | 'unconfigured' = hasKey || isMaskedKey ? 'connected' : 'unconfigured'

  // Build the model list from enabled models the user checked after fetching
  // (never a hardcoded preset catalog); legacy records fall back to the
  // single saved model.
  const storedEnabled = parseStoredModels(userProvider?.models || platformProvider?.models).filter((m) => m.enabled)
  const modelList: Array<{ id: string; name: string; type: string; typeLabel: string }> = storedEnabled.length > 0
    ? storedEnabled.map((m) => {
        const cap = m.capabilities[0]
        const type = cap === 'llm' ? 'text' : cap === 'tts' ? 'audio' : cap
        return { id: m.id, name: m.name, type, typeLabel: cap.toUpperCase() }
      })
    : (userProvider?.model || platformProvider?.model)
      ? (() => {
          const model = userProvider?.model || platformProvider?.model
          const typeInfo = inferModelType(model!)
          return [{ id: model!, name: model!, type: typeInfo.mediaType, typeLabel: typeInfo.label }]
        })()
      : []

  // Default model — either preset.defaultModel or the configured model
  const defaultModel = platformProvider?.model || userProvider?.model || preset?.defaultModel

  // Test result state
  const [testResult, setTestResult] = useState<{
    success: boolean
    model?: string
    error?: string
    responsePreview?: string
  } | null>(null)
  const [testing, setTesting] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [apiKeyInput, setApiKeyInput] = useState('')
  const [selectedModel, setSelectedModel] = useState(defaultModel ?? '')
  const [saving, setSaving] = useState(false)
  const [discovering, setDiscovering] = useState(false)
  const [discoverError, setDiscoverError] = useState('')
  const [models, setModels] = useState<ProviderModelEntry[]>(parseStoredModels(userProvider?.models || platformProvider?.models))
  const [imagePrice, setImagePrice] = useState(() => { const v = userProvider?.imageUnitPrice ?? platformProvider?.imageUnitPrice; return v === null || v === undefined ? '' : String(v) })
  const [imageCurrency, setImageCurrency] = useState(userProvider?.imagePriceCurrency || platformProvider?.imagePriceCurrency || '¥')
  const [baseUrl, setBaseUrl] = useState(userProvider?.baseUrl || platformProvider?.baseUrl || supplierPreset?.defaultBaseUrl || preset?.defaultBaseUrl || '')
  const protocol = userProvider?.protocol || platformProvider?.protocol || supplierPreset?.protocol || (provider === 'anthropic' || preset?.defaultBaseUrl?.includes('anthropic') ? 'anthropic' : 'openai')
  const actions = providerDetailActions({ hasKey: Boolean(apiKeyInput.trim()), configured: status === 'connected', baseUrl, custom: isCustom, saving, testing, discovering })

  useEffect(() => {
    setSelectedModel(defaultModel ?? '')
    setApiKeyInput('')
    setBaseUrl(userProvider?.baseUrl || platformProvider?.baseUrl || supplierPreset?.defaultBaseUrl || preset?.defaultBaseUrl || '')
    setModels(parseStoredModels(userProvider?.models || platformProvider?.models))
    setDiscoverError('')
    const v = userProvider?.imageUnitPrice ?? platformProvider?.imageUnitPrice
    setImagePrice(v === null || v === undefined ? '' : String(v))
    setImageCurrency(userProvider?.imagePriceCurrency || platformProvider?.imagePriceCurrency || '¥')
  }, [providerKey, defaultModel])

  const handleTest = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      let result
      if (apiKeyInput.trim()) {
        let usable = models.filter(m => m.enabled)
        if (!usable.length) {
          const discovered = await api.settings.discoverModels(baseUrl, apiKeyInput.trim(), protocol)
          const merged = mergeDiscoveredModels(models, discovered.models)
          setModels(merged)
          usable = merged.filter(m => m.enabled)
          if (!usable.length) { const llm = merged.find(m => m.capabilities.includes('llm')); if (llm) { usable = [llm]; setModels(merged.map(m => m.id === llm.id ? {...m, enabled:true} : m)) } }
        }
        if (!usable.length) throw new Error('未能获取语言模型，请检查 Base URL 和 API Key 后重试')
        const testModel = usable.find(m => m.id === selectedModel) ?? usable.find(m => m.capabilities.includes('llm')) ?? usable[0]
        result = await api.settings.testConnection(baseUrl, apiKeyInput.trim(), testModel.id, protocol, usable.map(m => ({id:m.id,type:m.capabilities[0]})))
      } else result = await onTest()
      if (result) setTestResult(result)
    } catch (err) { setTestResult({success:false,error:humanizeDiscoverError(err)})
    } finally {
      setTesting(false)
    }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await onDelete()
    } finally {
      setDeleting(false)
    }
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      await onSave({ category, provider, name: displayName, apiKey: apiKeyInput.trim(), baseUrl, model: selectedModel || models.find(m=>m.enabled)?.id || '', protocol, models: models.length ? JSON.stringify(models) : undefined, imageUnitPrice: imagePrice.trim() === '' ? null : Number(imagePrice), imagePriceCurrency: imageCurrency.trim() || '¥' })
    } finally {
      setSaving(false)
    }
  }

  const protocolLabel = protocol === 'custom'
    ? 'Custom'
    : protocol === 'anthropic'
      ? 'Anthropic'
      : 'OpenAI'

  const handleDiscover = async () => {
    setDiscovering(true); setDiscoverError('')
    try { const result = await api.settings.discoverModels(baseUrl, apiKeyInput.trim(), protocol); const merged = mergeDiscoveredModels(models, result.models); setModels(merged); if (!result.models.length) setDiscoverError('未发现可用模型，请检查 Base URL 和 API Key 后重试') }
    catch (err) { setDiscoverError(humanizeDiscoverError(err)) } finally { setDiscovering(false) }
  }
  const apiKeyDisplay = isMaskedKey
    ? '••••••••' + (platformProvider?.apiKey?.slice(-4) ?? '')
    : userProvider?.apiKey
      ? '••••••••' + userProvider.apiKey.slice(-4)
      : hasKey
        ? '••••••••'
        : '—'

  const visibleModels = modelList

  return (
    <div className="space-y-5">
      {/* Provider info header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="size-9 rounded bg-primary/10 flex items-center justify-center">
            <Plug className="size-4 text-primary" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold">{displayName}</h2>
              <Badge
                variant="outline"
                className={`text-[9px] px-1.5 py-0 ${
                  status === 'connected'
                    ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                    : 'bg-muted/30 text-muted-foreground border-border/30'
                }`}
              >
                {status === 'connected' ? 'CONNECTED' : 'UNCONFIGURED'}
              </Badge>
              {isActive && (
                <Badge className="text-[9px] px-1.5 py-0 bg-primary/10 text-primary border-primary/20">
                  {ts('currentUsing')}
                </Badge>
              )}
            </div>
            <p className="text-[10px] text-muted-foreground mt-0.5">
              {protocolLabel} · URL
            </p>
          </div>
        </div>
      </div>

      {supplierPreset?.signupUrl && (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-primary/20 bg-primary/5 px-4 py-3">
          <div className="flex-1 min-w-48">
            <p className="text-xs font-medium">还没有 {displayName} 账号？</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">注册供应商获取 API Key，填入下方即可拉取模型、体验工作台。</p>
          </div>
          <Button asChild size="sm" className="gap-1.5">
            <a href={supplierPreset.signupUrl} target="_blank" rel="noopener noreferrer">
              注册获取 API Key
              <ExternalLink className="size-3.5" />
            </a>
          </Button>
        </div>
      )}

      {/* Connection info card */}
      <Card className="border-border/50">
        <CardContent className="p-0">
          <div className="px-4 py-2.5 border-b border-border/30">
            <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
              Connection
            </p>
          </div>
          <div className="divide-y divide-border/30">
            <div className="px-4 py-2.5 grid grid-cols-3 gap-3 text-xs">
              <span className="text-muted-foreground">Model Protocol</span>
              <span className="col-span-2 font-mono">{protocolLabel}</span>
            </div>
            <div className="px-4 py-2.5 grid grid-cols-3 gap-3 text-xs">
              <span className="text-muted-foreground">Base URL</span>
              <Input value={baseUrl} onChange={e=>setBaseUrl(e.target.value)} className="col-span-2 h-8 text-xs" placeholder="请输入 Base URL" />
            </div>
            <div className="px-4 py-2.5 grid grid-cols-3 gap-3 text-xs">
              <span className="text-muted-foreground">API Key</span>
              <Input type="password" value={apiKeyInput} onChange={(e) => setApiKeyInput(e.target.value)} placeholder={hasKey ? `已配置（${apiKeyDisplay}），留空不修改` : '请输入 API Key'} className="col-span-2 h-8 text-xs" />
            </div>
            <div className="px-4 py-2.5 grid grid-cols-3 gap-3 text-xs">
              <span className="text-muted-foreground">图片单价（每张）</span>
              <div className="col-span-2 flex items-center gap-2">
                <Input value={imageCurrency} onChange={e=>setImageCurrency(e.target.value)} className="h-8 w-14 text-xs" aria-label="币种符号" />
                <Input type="number" min="0" step="0.0001" value={imagePrice} onChange={e=>setImagePrice(e.target.value)} className="h-8 flex-1 text-xs" placeholder="未配置则只显示张数，如 0.05" />
              </div>
            </div>
            <div className="px-4 py-2.5 grid grid-cols-3 gap-3 text-xs">
              <span className="text-muted-foreground">Env Variable</span>
              <span className="col-span-2 font-mono text-muted-foreground">
                {preset?.envKey || '—'}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Model list */}
      { (models.length > 0 || actions.canDiscover) && <Card className="border-border/50"><CardContent className="p-3 space-y-2"><div className="flex items-center gap-2"><Button size="sm" variant="outline" disabled={!actions.canDiscover} onClick={handleDiscover}>{discovering ? '拉取中…' : '拉取模型'}</Button>{discoverError && <span className="text-xs text-destructive">{discoverError}</span>}</div><div className="max-h-48 overflow-y-auto divide-y">{models.map(m=><label key={m.id} className="flex items-center gap-2 py-1.5 text-xs"><input type="checkbox" checked={m.enabled} onChange={e=>setModels(prev=>prev.map(x=>x.id===m.id?{...x,enabled:e.target.checked}:x))}/><code className="flex-1 truncate">{m.id}</code><Badge variant="outline">{m.capabilities.join(', ')}</Badge><input type="radio" name="default-model" checked={selectedModel===m.id} onChange={()=>setSelectedModel(m.id)} disabled={!m.enabled}/></label>)}</div></CardContent></Card>}
      {visibleModels.length > 0 && models.length === 0 && (
        <Card className="border-border/50">
          <CardContent className="p-0">
            <div className="px-4 py-2.5 border-b border-border/30">
              <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
                Model List
              </p>
            </div>
            <div className="divide-y divide-border/30">
              {visibleModels.map((m) => {
                const isDefault = m.id === selectedModel
                const tagColor = getTypeTagColor(m.type as 'text' | 'image' | 'video' | 'audio')
                return (
                  <div
                    key={m.id}
                    role="button" tabIndex={0} onClick={() => setSelectedModel(m.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setSelectedModel(m.id) }}
                    className={`px-4 py-2 flex items-center gap-2 text-xs cursor-pointer ${isDefault ? 'bg-primary/5' : 'hover:bg-muted/30'}`}
                  >
                    <Check
                      className={`size-3 flex-shrink-0 ${
                        isDefault ? 'text-emerald-500' : 'text-muted-foreground/40'
                      }`}
                    />
                    <code className="font-mono flex-1 truncate">{m.id}</code>
                    <Badge
                      variant="outline"
                      className={`text-[9px] px-1 py-0 ${tagColor.bg} ${tagColor.text} ${tagColor.border}`}
                    >
                      {m.typeLabel}
                    </Badge>
                    {isDefault && (
                      <Badge className="text-[9px] px-1 py-0 bg-primary/10 text-primary border-primary/20">
                        DEFAULT
                      </Badge>
                    )}
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Test result */}
      {testResult && (
        <div
          className={`flex items-start gap-2 p-2.5 rounded-md border text-xs ${
            testResult.success
              ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400'
              : 'border-destructive/30 bg-destructive/5 text-destructive'
          }`}
        >
          {testResult.success ? (
            <CheckCircle2 className="size-3.5 flex-shrink-0 mt-0.5" />
          ) : (
            <XCircle className="size-3.5 flex-shrink-0 mt-0.5" />
          )}
          <div className="flex-1 min-w-0">
            <span className="font-medium">
              {testResult.success ? ts('connectionSuccess') : ts('connectionFailed')}
            </span>
            {testResult.model && (
              <span className="text-muted-foreground ml-1">· {testResult.model}</span>
            )}
            {testResult.responsePreview && (
              <p className="text-muted-foreground truncate mt-0.5">
                {ts('responseLabel')}: {testResult.responsePreview}
              </p>
            )}
            {testResult.error && (
              <p className="break-all mt-0.5">{testResult.error}</p>
            )}
          </div>
        </div>
      )}

      {/* Action buttons */}
      <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/30">
        <Button size="sm" onClick={handleSave} disabled={!actions.canSave} className="gap-1.5 mr-auto">
          {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
          保存并设为当前供应商
        </Button>
        {!isCustom && isAdmin && (
          <Button
            variant="default"
            size="sm"
            onClick={onEdit}
            className="gap-1.5"
          >
            <Pencil className="size-3.5" />
            Edit
          </Button>
        )}
        {isCustom && (
          <Button
            variant="default"
            size="sm"
            onClick={onEdit}
            className="gap-1.5"
          >
            <Pencil className="size-3.5" />
            Edit
          </Button>
        )}
        <Button
          variant="outline"
          size="sm"
          onClick={handleTest}
          disabled={!actions.canTest}
          className="gap-1.5"
        >
          {testing ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Wifi className="size-3.5" />
          )}
          {ts('testConnection')}
        </Button>
        {userProvider && (
          <Button
            variant="outline"
            size="sm"
            onClick={handleDelete}
            disabled={deleting || savingUserProvider === `${category}-${provider}`}
            className="gap-1.5 text-destructive hover:text-destructive"
          >
            {deleting ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Trash2 className="size-3.5" />
            )}
            Delete
          </Button>
        )}
      </div>
      {actions.hint && <p className="text-xs text-muted-foreground">{actions.hint}</p>}
    </div>
  )
}
