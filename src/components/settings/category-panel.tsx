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


import { CATEGORY_META } from './shared'
import { ProviderCard } from './provider-cards'
import { UserProviderCard } from './user-provider-card'
// ============================================================
// Category Panel — renders the list of providers for one category
// ============================================================

export function CategoryPanel({
  category,
  providers,
  presets,
  userProviders,
  onSaveProvider,
  onSetActive,
  onTestConnection,
  testResult,
  testing,
  savingProvider,
  isAdmin,
  onSaveUserProvider,
  onDeleteUserProvider,
  onSetActiveUserProvider,
  savingUserProvider,
  hasPlatformDefault = false,
}: {
  category: AiCategory
  providers: ProviderConfig[]
  presets: ProviderPreset[]
  userProviders: ProviderConfig[]
  onSaveProvider: (config: ProviderConfig) => Promise<void>
  onSetActive: (category: AiCategory, provider: string) => void
  onTestConnection: (category: AiCategory) => void
  testResult: { success: boolean; provider?: string; model?: string; error?: string; responsePreview?: string } | null
  testing: boolean
  savingProvider: string | null
  isAdmin: boolean
  onSaveUserProvider: (data: { category: string; provider: string; name?: string; apiKey: string; baseUrl?: string; model?: string; isActive?: boolean }) => Promise<void>
  onDeleteUserProvider: (data: { category: string; provider: string }) => Promise<void>
  onSetActiveUserProvider: (category: string, provider: string) => void
  savingUserProvider: string | null
  hasPlatformDefault?: boolean
}) {
  const ts = useTranslations('settings')
  const meta = CATEGORY_META[category]

  // Find user-level active provider
  const userActiveProvider = userProviders.find((p) => p.isActive)

  return (
    <div className="space-y-4">
      {/* Category header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-primary">{meta.icon}</span>
          <h2 className="text-base font-bold">{ts(meta.labelKey)}</h2>
          <Badge variant="secondary" className="text-[10px]">
            {ts(meta.badgeKey)}
          </Badge>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onTestConnection(category)}
          disabled={testing}
          className="gap-1.5"
        >
          {testing ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : (
          <Wifi className="size-3.5" />
        )}
        {ts('testConnection')}
      </Button>
      </div>

      {/* Test result */}
      <AnimatePresence>
        {testResult && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
          >
            <Card
              className={`border-border/50 ${
                testResult.success ? 'border-emerald-500/30' : 'border-destructive/30'
              }`}
            >
              <CardContent className="p-3 flex items-start gap-3">
                {testResult.success ? (
                  <CheckCircle2 className="size-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="size-4 text-destructive flex-shrink-0 mt-0.5" />
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium">
                    {testResult.success ? ts('connectionSuccess') : ts('connectionFailed')}
                  </p>
                  {testResult.provider && (
                    <p className="text-xs text-muted-foreground">
                      {ts('providerLabel')}: {testResult.provider}
                      {testResult.model ? ` · ${ts('modelLabel')}: ${testResult.model}` : ''}
                    </p>
                  )}
                  {testResult.responsePreview && (
                    <p className="text-xs text-muted-foreground truncate">
                      {ts('responseLabel')}: {testResult.responsePreview}
                    </p>
                  )}
                  {testResult.error && (
                    <p className="text-xs text-destructive break-all">
                      {testResult.error}
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Platform shared key section (global config from admin) — admin only */}
      {isAdmin && providers.length > 0 && (
        <RadioGroup
          value={providers.find((p) => p.isActive)?.provider ?? ''}
          onValueChange={(val) => onSetActive(category, val)}
          className="space-y-3"
        >
          {providers.map((provider) => {
            const preset = presets.find((p) => p.provider === provider.provider)
            return (
              <ProviderCard
                key={`${provider.category}-${provider.provider}`}
                provider={provider}
                preset={preset}
                isActive={provider.isActive}
                onSetActive={() => onSetActive(category, provider.provider)}
                onSave={onSaveProvider}
                saving={savingProvider === `${provider.category}-${provider.provider}`}
                isAdmin={isAdmin}
              />
            )
          })}
        </RadioGroup>
      )}

      {/* User's own key section — visible for all users (admin included) */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 pt-2">
          <User className="size-4 text-amber-500" />
          <h3 className="text-sm font-semibold">{ts('myApiKey')}</h3>
          <Badge variant="secondary" className="text-[9px] bg-amber-500/10 text-amber-600 border-amber-500/20">
            {ts('priorityUse')}
          </Badge>
        </div>
        {!isAdmin && hasPlatformDefault ? (
          <p className="text-[11px] text-muted-foreground -mt-1">
            {ts('userKeyTipWithPlatform')}
          </p>
        ) : !isAdmin ? (
          <p className="text-[11px] text-muted-foreground -mt-1">
            {ts('userKeyTipNoPlatform')}
          </p>
        ) : (
          <p className="text-[11px] text-muted-foreground -mt-1">
            {ts('userKeyTipAdmin')}
          </p>
        )}
        {!isAdmin && hasPlatformDefault && (
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-sky-500/10 border border-sky-500/20">
            <Wifi className="size-3 text-sky-500" />
            <span className="text-[10px] text-sky-600 font-medium">{ts('platformKeyAvailable')}</span>
          </div>
        )}

          <RadioGroup
            value={userActiveProvider?.provider ?? ''}
            onValueChange={(val) => onSetActiveUserProvider(category, val)}
            className="space-y-3"
          >
            {presets.map((preset) => {
              const userProvider = userProviders.find((p) => p.provider === preset.provider)
              const isUserActive = userActiveProvider?.provider === preset.provider
              return (
                <UserProviderCard
                  key={`user-${category}-${preset.provider}`}
                  provider={userProvider ?? null}
                  preset={preset}
                  isActive={isUserActive}
                  onSetActive={() => onSetActiveUserProvider(category, preset.provider)}
                  onSave={onSaveUserProvider}
                  onDelete={() => onDeleteUserProvider({ category, provider: preset.provider })}
                  saving={savingUserProvider === `${category}-${preset.provider}`}
                />
              )
            })}
          </RadioGroup>
      </div>

      {/* Helpful hint */}
      <div className="flex items-start gap-2 p-3 rounded-lg bg-muted/20 border border-border/30">
        <Copy className="size-3.5 text-muted-foreground mt-0.5 flex-shrink-0" />
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          {ts('noApiKeyHint')}
        </p>
      </div>
    </div>
  )
}
