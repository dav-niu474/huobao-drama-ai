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


export type { ProviderConfig, AiCategory, ProviderPreset, ModelOption } from '@/lib/api'
// ============================================================
// SidebarItem — left navigation entry
// ============================================================

export function SidebarItem({
  icon: Icon,
  label,
  active,
  onClick,
  warning = false,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  active: boolean
  onClick: () => void
  warning?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs transition-colors text-left ${
        active
          ? 'bg-primary/10 text-primary font-medium'
          : 'text-muted-foreground hover:text-foreground hover:bg-muted/40'
      }`}
    >
      <Icon className="size-3.5 flex-shrink-0" />
      <span className="flex-1 truncate">{label}</span>
      {warning && (
        <span className="inline-block size-1.5 rounded-full bg-amber-500 flex-shrink-0" />
      )}
    </button>
  )
}

// ============================================================
// Category metadata
// ============================================================

export const CATEGORY_META: Record<AiCategory, { labelKey: string; icon: React.ReactNode; badgeKey: string }> = {
  llm: {
    labelKey: 'llmModel',
    icon: <Sparkles className="size-4" />,
    badgeKey: 'llmBadge',
  },
  image: {
    labelKey: 'imageGeneration',
    icon: <ImageIcon className="size-4" />,
    badgeKey: 'imageBadge',
  },
  video: {
    labelKey: 'videoGeneration',
    icon: <Film className="size-4" />,
    badgeKey: 'videoBadge',
  },
  tts: {
    labelKey: 'ttsSynthesis',
    icon: <Volume2 className="size-4" />,
    badgeKey: 'ttsBadge',
  },
}

// ============================================================
// Agent type for config
// ============================================================

export interface AgentInfo {
  agentType: string
  name: string
  description: string
  config: {
    systemPrompt: string
    model: string | null
    temperature: number
    maxTokens: number
    isActive: boolean
  }
  defaultSystemPrompt: string
  tools: Array<{ name: string; description: string; parameters: Record<string, unknown> }>
  skillContent: string | null
}

// ============================================================
// Model Selector — dropdown for available models with custom input
// ============================================================

export const TAG_STYLES: Record<string, string> = {
  '推荐': 'bg-amber-500/15 text-amber-600 border-amber-500/20',
  '最新': 'bg-emerald-500/15 text-emerald-600 border-emerald-500/20',
  '快速': 'bg-sky-500/15 text-sky-600 border-sky-500/20',
  '经济': 'bg-violet-500/15 text-violet-600 border-violet-500/20',
  '推理': 'bg-rose-500/15 text-rose-600 border-rose-500/20',
  '高清': 'bg-teal-500/15 text-teal-600 border-teal-500/20',
}

export const TAG_I18N_KEYS: Record<string, string> = {
  '推荐': 'tagRecommended',
  '最新': 'tagNewest',
  '快速': 'tagFast',
  '经济': 'tagEconomical',
  '推理': 'tagReasoning',
  '高清': 'tagHD',
}

export function ModelSelector({
  models,
  value,
  onChange,
  defaultModel,
  disabled = false,
}: {
  models: ModelOption[]
  value: string
  onChange: (val: string) => void
  defaultModel: string
  disabled?: boolean
}) {
  const ts = useTranslations('settings')
  const tc = useTranslations('common')
  const [showCustom, setShowCustom] = useState(false)
  const [customValue, setCustomValue] = useState(value)

  // Check if current value matches any known model
  const isKnownModel = models.some((m) => m.id === value)

  // Sync custom value when value changes
  useEffect(() => {
    setCustomValue(value)
  }, [value])

  const handleModelSelect = (modelId: string) => {
    onChange(modelId)
    setShowCustom(false)
  }

  const handleCustomConfirm = () => {
    if (customValue.trim()) {
      onChange(customValue.trim())
      setShowCustom(false)
    }
  }

  return (
    <div className="space-y-2">
      {/* Model list - scrollable with native overflow + global scrollbar CSS */}
      <div className="max-h-72 overflow-y-auto overscroll-contain">
        <div className="flex flex-col gap-1.5 pr-1">
          {models.map((m) => {
            const isSelected = value === m.id
            return (
              <div
                key={m.id}
                role="button"
                tabIndex={disabled ? -1 : 0}
                onClick={() => !disabled && handleModelSelect(m.id)}
                onKeyDown={(e) => { if (!disabled && (e.key === 'Enter' || e.key === ' ')) handleModelSelect(m.id) }}
                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md border text-left transition-all duration-150 ${
                  disabled ? 'opacity-50 cursor-not-allowed' :
                  isSelected
                    ? 'border-primary/50 bg-primary/10 ring-1 ring-primary/20 cursor-pointer'
                    : 'border-border/40 bg-muted/20 hover:bg-muted/40 hover:border-border/60 cursor-pointer'
                }`}
              >
                {/* Selection indicator */}
                {isSelected && (
                  <Check className="size-3 text-primary flex-shrink-0" />
                )}
                {/* Model info - contained within card */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-medium truncate">{m.name}</span>
                    {m.id === defaultModel && (
                      <span className="text-[8px] px-1 py-px rounded bg-primary/10 text-primary border border-primary/20 flex-shrink-0 whitespace-nowrap">
                        {ts('defaultLabel')}
                      </span>
                    )}
                    {m.tags && m.tags.length > 0 && (
                      <span className="flex gap-0.5 flex-shrink-0">
                        {m.tags.map((tag) => (
                          <span
                            key={tag}
                            className={`text-[8px] px-1 py-px rounded border whitespace-nowrap ${TAG_STYLES[tag] ?? 'bg-muted/30 text-muted-foreground border-border/30'}`}
                          >
                            {TAG_I18N_KEYS[tag] ? ts(TAG_I18N_KEYS[tag]) : tag}
                          </span>
                        ))}
                      </span>
                    )}
                  </div>
                  <p className="text-[9px] text-muted-foreground truncate leading-tight mt-0.5">{m.id}</p>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Custom model input toggle */}
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="text-[10px] h-6 gap-1"
          onClick={() => setShowCustom(!showCustom)}
          disabled={disabled}
        >
          <ListChecks className="size-3" />
          {showCustom ? ts('collapseCustomInput') : ts('manualInputModelId')}
        </Button>
        {!isKnownModel && value && (
          <span className="text-[10px] text-muted-foreground truncate">
            {ts('currentLabel')}: <code className="bg-muted/50 px-1 rounded">{value}</code>
          </span>
        )}
      </div>

      {/* Custom model input */}
      {showCustom && (
        <div className="flex gap-2">
          <Input
            placeholder={ts('modelIdPlaceholder')}
            value={customValue}
            onChange={(e) => setCustomValue(e.target.value)}
            className="bg-muted/30 border-border/50 text-xs flex-1"
            disabled={disabled}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleCustomConfirm()
            }}
          />
          <Button
            type="button"
            size="sm"
            onClick={handleCustomConfirm}
            disabled={disabled}
            className="text-[10px] h-9"
          >
            {tc('apply')}
          </Button>
        </div>
      )}
    </div>
  )
}
