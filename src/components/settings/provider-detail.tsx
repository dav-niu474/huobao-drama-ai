'use client'

import { useEffect, useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useTranslations } from 'next-intl'
import { useAppStore } from '@/lib/store'
import { api, type ProviderConfig, type AiCategory, type ProviderPreset, type ModelOption } from '@/lib/api'
import { PROVIDER_PRESETS, SUPPLIER_PRESETS } from '@/lib/provider-presets'
import { parseStoredModels } from '@/lib/provider-models'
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
  onSave: (data: { category: AiCategory; provider: string; name: string; apiKey: string; baseUrl: string; model: string }) => Promise<void>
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

  useEffect(() => {
    setSelectedModel(defaultModel ?? '')
    setApiKeyInput('')
  }, [providerKey, defaultModel])

  const handleTest = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      const result = await onTest()
      if (result) setTestResult(result)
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
      await onSave({ category, provider, name: displayName, apiKey: apiKeyInput.trim(), baseUrl, model: selectedModel })
    } finally {
      setSaving(false)
    }
  }

  const protocolLabel = preset?.provider === 'custom'
    ? 'Custom'
    : preset?.defaultBaseUrl?.includes('anthropic')
      ? 'Anthropic'
      : 'OpenAI'

  const baseUrl = userProvider?.baseUrl || platformProvider?.baseUrl || supplierPreset?.defaultBaseUrl || preset?.defaultBaseUrl || '—'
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
              <span className="col-span-2 font-mono break-all">{baseUrl}</span>
            </div>
            <div className="px-4 py-2.5 grid grid-cols-3 gap-3 text-xs">
              <span className="text-muted-foreground">API Key</span>
              <Input type="password" value={apiKeyInput} onChange={(e) => setApiKeyInput(e.target.value)} placeholder={hasKey ? `已配置（${apiKeyDisplay}），留空不修改` : '请输入 API Key'} className="col-span-2 h-8 text-xs" />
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
      {visibleModels.length > 0 && (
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
        <Button size="sm" onClick={handleSave} disabled={saving || !selectedModel} className="gap-1.5 mr-auto">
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
          disabled={testing || status === 'unconfigured'}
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
    </div>
  )
}
