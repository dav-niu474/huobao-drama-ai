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
// User Provider Card — editable card for non-admin users
// to configure their own API keys per provider
// ============================================================

export function UserProviderCard({
  provider,
  preset,
  isActive,
  onSetActive,
  onSave,
  onDelete,
  saving,
}: {
  provider: ProviderConfig | null // null means user hasn't configured this provider yet
  preset: ProviderPreset | undefined
  isActive: boolean
  onSetActive: () => void
  onSave: (data: { category: string; provider: string; name?: string; apiKey: string; baseUrl?: string; model?: string; isActive?: boolean }) => Promise<void>
  onDelete: () => Promise<void>
  saving: boolean
}) {
  const ts = useTranslations('settings')
  const [expanded, setExpanded] = useState(false)
  const [expandDone, setExpandDone] = useState(false)
  const [apiKey, setApiKey] = useState(provider?.apiKey ?? '')
  const [baseUrl, setBaseUrl] = useState(provider?.baseUrl ?? preset?.defaultBaseUrl ?? '')
  const [model, setModel] = useState(provider?.model ?? preset?.defaultModel ?? '')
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

  const hasConfig = Boolean(provider?.apiKey?.trim())
  // Fix: derive category from preset when provider is null
  const category = provider?.category ?? (preset ? (Object.entries(PROVIDER_PRESETS).find(([, presets]) => presets.some(p => p.provider === preset.provider))?.[0] ?? '') : '')
  const providerName = preset?.name ?? provider?.provider ?? ''

  // Sync when provider data changes
  useEffect(() => {
    setApiKey(provider?.apiKey ?? '')
    setBaseUrl(provider?.baseUrl ?? preset?.defaultBaseUrl ?? '')
    setModel(provider?.model ?? preset?.defaultModel ?? '')
  }, [provider?.apiKey, provider?.baseUrl, provider?.model, preset?.defaultBaseUrl, preset?.defaultModel])

  // Auto-expand if active
  useEffect(() => {
    if (isActive) setExpanded(true)
  }, [isActive])

  useEffect(() => {
    if (!expanded) setExpandDone(false)
  }, [expanded])

  const handleSave = async () => {
    if (!apiKey.trim()) return
    setLocalSaving(true)
    try {
      await onSave({
        category,
        provider: preset?.provider ?? provider?.provider ?? '',
        name: preset?.name,
        apiKey,
        baseUrl,
        model,
        isActive: true,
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
      const result = await api.ai.testConnection(
        category as AiCategory,
        model,
        {
          provider: preset?.provider ?? provider?.provider ?? '',
          apiKey: apiKey || undefined,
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
      className={`border-border/50 transition-all duration-200 border-dashed ${
        isActive
          ? 'ring-1 ring-amber-500/40 bg-amber-50/5 dark:bg-amber-950/10'
          : 'bg-card/50 hover:bg-card/80'
      }`}
    >
      <CardContent className="p-4 sm:p-5">
        {/* Provider header row */}
        <div className="flex items-start gap-3">
          {/* Radio button */}
          <div className="pt-0.5">
            <RadioGroup
              value={isActive ? (preset?.provider ?? provider?.provider ?? '') : ''}
              onValueChange={() => { if (!isActive) onSetActive() }}
              className="flex"
            >
              <RadioGroupItem
                value={preset?.provider ?? provider?.provider ?? ''}
                id={`user-${category}-${preset?.provider ?? provider?.provider ?? ''}`}
                className={isActive ? 'text-amber-500 border-amber-500' : ''}
              />
            </RadioGroup>
          </div>

          {/* Provider info */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Label
                htmlFor={`user-${category}-${preset?.provider ?? provider?.provider ?? ''}`}
                className="text-sm font-semibold cursor-pointer"
              >
                {providerName}
              </Label>
              {isActive ? (
                <Badge className="text-[10px] bg-amber-500/15 text-amber-600 border-amber-500/20 hover:bg-amber-500/20">
                  {ts('currentUsing')}
                </Badge>
              ) : null}
              {hasConfig ? (
                <Badge
                  variant="secondary"
                  className="text-[10px] bg-amber-500/10 text-amber-600 border-amber-500/20 gap-1"
                >
                  <Zap className="size-2.5" />
                  {ts('selfProvidedKey')}
                </Badge>
              ) : (
                <Badge
                  variant="secondary"
                  className="text-[10px] bg-muted/30 text-muted-foreground border-border/30"
                >
                  {ts('notConfigured')}
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {ts('keyPriority')}
            </p>
          </div>

          {/* Expand toggle */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setExpanded(!expanded)}
            className="text-muted-foreground hover:text-foreground -mr-2"
          >
            {expanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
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
                    {ts('myApiKey')}
                  </Label>
                  <div className="relative">
                    <Input
                      type={showKey ? 'text' : 'password'}
                      placeholder="sk-..."
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      className={`bg-muted/30 border-border/50 ${apiKey.trim() ? 'pr-10' : ''}`}
                    />
                    {apiKey.trim() && (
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
                  {!apiKey.trim() && (
                    <p className="text-[10px] text-muted-foreground/80 flex items-start gap-1">
                      <Info className="size-3 mt-0.5 flex-shrink-0" />
                      {ts('myKeyTip')}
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
                    className="bg-muted/30 border-border/50"
                  />
                  {preset?.defaultBaseUrl && baseUrl !== preset.defaultBaseUrl && (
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
                  {preset?.availableModels && preset.availableModels.length > 0 ? (
                    <ModelSelector
                      models={preset.availableModels}
                      value={model}
                      onChange={setModel}
                      defaultModel={preset.defaultModel}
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

                {/* Action buttons */}
                <div className="flex items-center justify-between pt-1">
                  {hasConfig && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={onDelete}
                      className="text-[10px] h-8 gap-1 text-destructive hover:text-destructive"
                    >
                      <Trash2 className="size-3" />
                      {ts('deleteMyConfig')}
                    </Button>
                  )}
                  <div className="flex gap-2 ml-auto">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleTest}
                      disabled={testing || isSaving || !apiKey.trim()}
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
                      disabled={isSaving || !apiKey.trim()}
                      className="gap-1.5"
                    >
                      {isSaving ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Save className="size-3.5" />
                      )}
                      {ts('saveMyConfig')}
                    </Button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </CardContent>
    </Card>
  )
}
