'use client'

import { useEffect, useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useTranslations } from 'next-intl'
import { useAppStore } from '@/lib/store'
import { api, type ProviderConfig, type AiCategory, type ProviderPreset, type ModelOption } from '@/lib/api'
import { PROVIDER_PRESETS } from '@/lib/provider-presets'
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


import { ModelSelector } from './shared'
// ============================================================
// Provider Card — one per provider within a category
// ============================================================

export function ProviderCard({
  provider,
  preset,
  isActive,
  onSetActive,
  onSave,
  saving,
  isAdmin,
}: {
  provider: ProviderConfig
  preset: ProviderPreset | undefined
  isActive: boolean
  onSetActive: () => void
  onSave: (updated: ProviderConfig) => Promise<void>
  saving: boolean
  isAdmin: boolean
}) {
  const ts = useTranslations('settings')
  const [expanded, setExpanded] = useState(isActive)
  const [expandDone, setExpandDone] = useState(false)
  // Track whether the user has edited the API key since loading
  // If the key is masked (starts with ****), we need to know it hasn't been changed
  const isMaskedKey = (provider.apiKey ?? '').startsWith('****')
  const [apiKey, setApiKey] = useState(isMaskedKey ? '' : (provider.apiKey ?? ''))
  const [apiKeyEdited, setApiKeyEdited] = useState(false)
  const [baseUrl, setBaseUrl] = useState(provider.baseUrl ?? '')
  const [model, setModel] = useState(provider.model ?? '')
  const [showKey, setShowKey] = useState(false)
  const [localSaving, setLocalSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{
    success: boolean
    provider?: string
    model?: string
    error?: string
    responsePreview?: string
    latency?: number
  } | null>(null)

  // Sync local state when provider data changes
  useEffect(() => {
    const newMasked = (provider.apiKey ?? '').startsWith('****')
    setApiKey(newMasked ? '' : (provider.apiKey ?? ''))
    setApiKeyEdited(false)
    setBaseUrl(provider.baseUrl ?? '')
    setModel(provider.model ?? '')
  }, [provider.apiKey, provider.baseUrl, provider.model])

  // Auto-expand active provider
  useEffect(() => {
    if (isActive) setExpanded(true)
  }, [isActive])

  // Reset expandDone when collapsing
  useEffect(() => {
    if (!expanded) setExpandDone(false)
  }, [expanded])

  // For non-admin: a masked key still counts as "configured"
  const hasApiKey = Boolean(apiKey.trim()) || isMaskedKey

  const handleApiKeyChange = (value: string) => {
    setApiKey(value)
    setApiKeyEdited(true)
  }

  const handleSave = async () => {
    setLocalSaving(true)
    try {
      await onSave({
        ...provider,
        // If key wasn't edited and current is masked, send the masked value
        // The backend will detect masked keys and preserve the existing one
        apiKey: apiKeyEdited ? apiKey : (isMaskedKey ? provider.apiKey : apiKey),
        baseUrl,
        model,
      })
    } finally {
      setLocalSaving(false)
    }
  }

  const isSaving = saving || localSaving

  const handleTest = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      // Use current local values (not saved yet) for testing
      const effectiveApiKey = apiKeyEdited ? apiKey : (isMaskedKey ? '' : apiKey)
      const result = await api.ai.testConnection(
        provider.category,
        model,
        {
          provider: provider.provider,
          apiKey: effectiveApiKey || undefined,
          baseUrl: baseUrl || undefined,
        }
      )
      setTestResult(result)
    } catch (error) {
      setTestResult({
        success: false,
        error: error instanceof Error ? error.message : ts('testFailed'),
      })
    } finally {
      setTesting(false)
    }
  }

  return (
    <Card
      className={`border-border/50 transition-all duration-200 ${
        isActive
          ? 'ring-1 ring-primary/30 bg-card'
          : 'bg-card/50 hover:bg-card/80'
      }`}
    >
      <CardContent className="p-4 sm:p-5">
        {/* Provider header row */}
        <div className="flex items-start gap-3">
          {/* Radio button to set active */}
          <div className="pt-0.5">
            <RadioGroup
              value={isActive ? provider.provider : ''}
              onValueChange={() => {
                if (isAdmin && !isActive) onSetActive()
              }}
              className="flex"
            >
              <RadioGroupItem
                value={provider.provider}
                id={`${provider.category}-${provider.provider}`}
                disabled={!isAdmin}
                className={isActive ? 'text-primary border-primary' : ''}
              />
            </RadioGroup>
          </div>

          {/* Provider info */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Label
                htmlFor={`${provider.category}-${provider.provider}`}
                className="text-sm font-semibold cursor-pointer"
              >
                {provider.name}
              </Label>
              {isActive ? (
                <Badge className="text-[10px] bg-primary/15 text-primary border-primary/20 hover:bg-primary/20">
                  {ts('currentUsing')}
                </Badge>
              ) : null}
              {hasApiKey ? (
                <Badge
                  variant="secondary"
                  className="text-[10px] bg-emerald-500/10 text-emerald-500 border-emerald-500/20 gap-1"
                >
                  <CheckCircle2 className="size-2.5" />
                  {ts('configured')}
                </Badge>
              ) : (
                <Badge
                  variant="secondary"
                  className="text-[10px] bg-destructive/10 text-destructive border-destructive/20 gap-1"
                >
                  <span className="inline-block size-1.5 rounded-full bg-destructive" />
                  {ts('notConfigured')}
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
              {preset?.description ?? provider.name}
            </p>
            {isAdmin && preset?.envKey && (
              <p className="text-[10px] text-muted-foreground/70 mt-0.5">
                {ts('envVariable')}: {preset.envKey}
              </p>
            )}
          </div>

          {/* Expand toggle */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setExpanded(!expanded)}
            className="text-muted-foreground hover:text-foreground -mr-2"
          >
            {expanded ? (
              <ChevronUp className="size-4" />
            ) : (
              <ChevronDown className="size-4" />
            )}
          </Button>
        </div>

        {/* Expandable configuration */}
        <AnimatePresence>
          {expanded && (
            <motion.div
              initial={{ maxHeight: 0, opacity: 0 }}
              animate={{ maxHeight: 2000, opacity: 1 }}
              exit={{ maxHeight: 0, opacity: 0 }}
              transition={{ duration: 0.25, ease: 'easeInOut' }}
              className={expandDone ? '' : 'overflow-hidden'}
              onAnimationComplete={() => setExpandDone(true)}
            >
              <div className="mt-4 pt-4 border-t border-border/30 space-y-4">
                {/* API Key */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium flex items-center gap-1.5">
                    <Key className="size-3" />
                    {ts('apiKey')}
                    {!isAdmin && isMaskedKey && (
                      <Badge variant="secondary" className="text-[9px] px-1.5 py-0 bg-amber-500/10 text-amber-600 border-amber-500/20">
                        {ts('adminOnlyVisible')}
                      </Badge>
                    )}
                  </Label>
                  <div className="relative">
                    <Input
                      type={showKey ? 'text' : 'password'}
                      placeholder={isAdmin ? 'sk-...' : (isMaskedKey ? ts('adminConfigured') : 'sk-...')}
                      value={isAdmin ? apiKey : (isMaskedKey ? provider.apiKey : apiKey)}
                      onChange={(e) => handleApiKeyChange(e.target.value)}
                      disabled={!isAdmin}
                      className="bg-muted/30 border-border/50 pr-10"
                    />
                    {isAdmin && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowKey(!showKey)}
                        className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                      >
                        {showKey ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                      </Button>
                    )}
                  </div>
                  {!hasApiKey && (
                    <p className="text-[10px] text-muted-foreground/80 flex items-start gap-1">
                      <Info className="size-3 mt-0.5 flex-shrink-0" />
                      {ts('noApiKeyTip')}
                    </p>
                  )}
                </div>

                {/* Base URL */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">{ts('baseUrl')}</Label>
                  <Input
                    placeholder={
                      preset?.defaultBaseUrl
                        ? ts('defaultBaseUrl', { url: preset.defaultBaseUrl })
                        : 'https://api.example.com/v1'
                    }
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    disabled={!isAdmin}
                    className="bg-muted/30 border-border/50"
                  />
                  {isAdmin && preset?.defaultBaseUrl && baseUrl !== preset.defaultBaseUrl && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="text-[10px] h-6"
                      onClick={() => setBaseUrl(preset.defaultBaseUrl)}
                    >
                      {ts('restoreDefaultBaseUrl')}
                    </Button>
                  )}
                </div>

                {/* Model Selection */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium flex items-center gap-1.5">
                    <Cpu className="size-3" />
                    {ts('model')}
                  </Label>
                  {/* Model selector with dropdown if available */}
                  {preset?.availableModels && preset.availableModels.length > 0 ? (
                    <ModelSelector
                      models={preset.availableModels}
                      value={model}
                      onChange={setModel}
                      defaultModel={preset.defaultModel}
                      disabled={!isAdmin}
                    />
                  ) : (
                    <Input
                      placeholder={
                        preset?.defaultModel
                          ? ts('defaultModel', { model: preset.defaultModel })
                          : 'model-name'
                      }
                      value={model}
                      onChange={(e) => setModel(e.target.value)}
                      disabled={!isAdmin}
                      className="bg-muted/30 border-border/50"
                    />
                  )}
                </div>

                {/* Test result display */}
                {testResult && (
                  <div className={`flex items-start gap-2 p-2.5 rounded-md border text-xs ${
                    testResult.success
                      ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400'
                      : 'border-destructive/30 bg-destructive/5 text-destructive'
                  }`}>
                    {testResult.success
                      ? <CheckCircle2 className="size-3.5 flex-shrink-0 mt-0.5" />
                      : <XCircle className="size-3.5 flex-shrink-0 mt-0.5" />
                    }
                    <div className="flex-1 min-w-0">
                      <span className="font-medium">{testResult.success ? ts('connectionSuccess') : ts('connectionFailed')}</span>
                      {testResult.model && <span className="text-muted-foreground ml-1">· {testResult.model}</span>}
                      {testResult.latency && <span className="text-muted-foreground ml-1">{testResult.latency}ms</span>}
                      {testResult.responsePreview && (
                        <p className="text-muted-foreground truncate mt-0.5">{ts('responseLabel')}: {testResult.responsePreview}</p>
                      )}
                      {testResult.error && (
                        <p className="break-all mt-0.5">{testResult.error}</p>
                      )}
                    </div>
                  </div>
                )}

                {/* Action buttons — admin only */}
                {isAdmin && (
                <div className="flex items-center justify-end gap-2 pt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleTest}
                    disabled={testing || isSaving || !hasApiKey}
                    className="gap-1.5"
                  >
                    {testing ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Wifi className="size-3.5" />
                    )}
                    {ts('testConnection')}
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleSave}
                    disabled={isSaving}
                    className="amber-glow"
                  >
                    {isSaving ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Save className="size-3.5" />
                    )}
                    {ts('saveConfig')}
                  </Button>
                </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </CardContent>
    </Card>
  )
}

