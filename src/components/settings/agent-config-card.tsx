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


import type { AgentInfo } from './shared'
// ============================================================
// Agent Config Card — one per agent type
// ============================================================

export function AgentConfigCard({
  agent,
  saving,
  onSave,
}: {
  agent: AgentInfo
  saving: boolean
  onSave: (agentType: string, config: Partial<AgentInfo['config']>) => Promise<void>
}) {
  const ts = useTranslations('settings')
  const [expanded, setExpanded] = useState(false)
  const [promptExpanded, setPromptExpanded] = useState(false)
  const [toolsExpanded, setToolsExpanded] = useState(false)
  const [skillExpanded, setSkillExpanded] = useState(false)
  const [systemPrompt, setSystemPrompt] = useState(agent.config.systemPrompt)
  const [model, setModel] = useState(agent.config.model ?? '')
  const [temperature, setTemperature] = useState(agent.config.temperature)
  const [maxTokens, setMaxTokens] = useState(agent.config.maxTokens)
  const [isActive, setIsActive] = useState(agent.config.isActive)

  // Track the agent key to detect when we need to re-sync state
  const agentKey = `${agent.agentType}-${agent.config.systemPrompt}-${agent.config.model}-${agent.config.temperature}-${agent.config.maxTokens}-${agent.config.isActive}`
  const [prevAgentKey, setPrevAgentKey] = useState(agentKey)
  if (agentKey !== prevAgentKey) {
    setPrevAgentKey(agentKey)
    setSystemPrompt(agent.config.systemPrompt)
    setModel(agent.config.model ?? '')
    setTemperature(agent.config.temperature)
    setMaxTokens(agent.config.maxTokens)
    setIsActive(agent.config.isActive)
  }

  const hasCustomPrompt = systemPrompt !== agent.defaultSystemPrompt

  const handleSave = async (updates: Partial<AgentInfo['config']>) => {
    await onSave(agent.agentType, updates)
  }

  const handleToggleActive = async (checked: boolean) => {
    setIsActive(checked)
    await handleSave({ isActive: checked })
  }

  const handleResetPrompt = async () => {
    setSystemPrompt(agent.defaultSystemPrompt)
    await handleSave({ systemPrompt: agent.defaultSystemPrompt })
  }

  return (
    <Card className={`border-border/50 transition-all duration-200 ${isActive ? 'bg-card' : 'bg-card/50 opacity-75'}`}>
      <CardContent className="p-4 sm:p-5">
        {/* Agent header */}
        <div className="flex items-start gap-3">
          <div className="flex-shrink-0 size-9 rounded bg-primary/10 flex items-center justify-center">
            <Bot className="size-4 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold">{agent.name}</span>
              <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-mono">
                {agent.agentType}
              </Badge>
              {isActive ? (
                <Badge className="text-[10px] bg-emerald-500/10 text-emerald-500 border-emerald-500/20">
                  {ts('enabled')}
                </Badge>
              ) : (
                <Badge variant="secondary" className="text-[10px]">
                  {ts('disabledLabel')}
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
              {agent.description}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Switch
              checked={isActive}
              onCheckedChange={handleToggleActive}
            />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setExpanded(!expanded)}
              className="text-muted-foreground hover:text-foreground -mr-2"
            >
              {expanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
            </Button>
          </div>
        </div>

        {/* Expandable config */}
        <AnimatePresence>
          {expanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="mt-4 pt-4 border-t border-border/30 space-y-5">
                {/* Model */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium flex items-center gap-1.5">
                    <Cpu className="size-3" />
                    {ts('model')}
                  </Label>
                  <Input
                    placeholder={ts('modelPlaceholder')}
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    onBlur={() => handleSave({ model: model || null })}
                    className="bg-muted/30 border-border/50 text-sm"
                  />
                  <p className="text-[10px] text-muted-foreground">
                    {ts('followGlobalLlm')}
                  </p>
                  {model && (
                    <div className="flex items-center gap-2 mt-1">
                      <Badge variant="secondary" className="text-[9px] bg-amber-500/10 text-amber-600 border-amber-500/20">
                        覆盖全局模型
                      </Badge>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-[10px] h-5 px-2 text-muted-foreground hover:text-foreground"
                        onClick={() => {
                          setModel('')
                          handleSave({ model: null })
                        }}
                      >
                        清空（跟随全局 LLM）
                      </Button>
                    </div>
                  )}
                </div>

                {/* Temperature */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-medium">Temperature</Label>
                    <span className="text-xs font-mono text-primary">{temperature.toFixed(1)}</span>
                  </div>
                  <Slider
                    value={[temperature]}
                    onValueChange={([val]) => setTemperature(val)}
                    onValueCommit={([val]) => handleSave({ temperature: val })}
                    min={0}
                    max={2}
                    step={0.1}
                    className="w-full"
                  />
                  <div className="flex justify-between text-[10px] text-muted-foreground">
                    <span>{ts('precise')}</span>
                    <span>{ts('creative')}</span>
                  </div>
                </div>

                {/* Max Tokens */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Max Tokens</Label>
                  <Input
                    type="number"
                    min={256}
                    max={32768}
                    step={256}
                    value={maxTokens}
                    onChange={(e) => setMaxTokens(Number(e.target.value))}
                    onBlur={() => handleSave({ maxTokens: maxTokens })}
                    className="bg-muted/30 border-border/50 text-sm"
                  />
                </div>

                {/* System Prompt Editor */}
                <Collapsible open={promptExpanded} onOpenChange={setPromptExpanded}>
                  <CollapsibleTrigger className="flex items-center gap-2 text-xs font-medium w-full hover:text-foreground transition-colors">
                    <Sparkles className="size-3 text-primary" />
                    {ts('systemPrompt')}
                    {hasCustomPrompt && (
                      <Badge variant="secondary" className="text-[9px] px-1 py-0 bg-amber-500/10 text-amber-600 border-amber-500/20">
                        {ts('customized')}
                      </Badge>
                    )}
                    <ChevronDown className={`size-3 ml-auto transition-transform ${promptExpanded ? 'rotate-180' : ''}`} />
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <div className="mt-2 space-y-2">
                      <Textarea
                        value={systemPrompt}
                        onChange={(e) => setSystemPrompt(e.target.value)}
                        className="min-h-[200px] bg-muted/30 border-border/50 text-xs leading-relaxed font-mono"
                      />
                      <div className="flex items-center justify-between">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="text-[10px] h-7 gap-1"
                          onClick={handleResetPrompt}
                          disabled={!hasCustomPrompt}
                        >
                          <RotateCcw className="size-3" />
                          {ts('resetDefaultPrompt')}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          className="text-[10px] h-7"
                          onClick={() => handleSave({ systemPrompt })}
                          disabled={saving}
                        >
                          {saving ? <Loader2 className="size-3 animate-spin" /> : <Save className="size-3" />}
                          {ts('savePrompt')}
                        </Button>
                      </div>
                    </div>
                  </CollapsibleContent>
                </Collapsible>

                {/* Tools List */}
                <Collapsible open={toolsExpanded} onOpenChange={setToolsExpanded}>
                  <CollapsibleTrigger className="flex items-center gap-2 text-xs font-medium w-full hover:text-foreground transition-colors">
                    <Wrench className="size-3 text-primary" />
                    {ts('availableTools')}
                    <Badge variant="secondary" className="text-[9px] px-1 py-0">
                      {agent.tools.length}
                    </Badge>
                    <ChevronDown className={`size-3 ml-auto transition-transform ${toolsExpanded ? 'rotate-180' : ''}`} />
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <div className="mt-2 space-y-2">
                      {agent.tools.map((tool) => (
                        <div key={tool.name} className="rounded-md border border-border/40 bg-muted/20 p-2.5">
                          <div className="flex items-center gap-2 mb-0.5">
                            <code className="text-xs font-medium text-primary">{tool.name}</code>
                          </div>
                          <p className="text-[11px] text-muted-foreground leading-relaxed">
                            {tool.description}
                          </p>
                        </div>
                      ))}
                      {agent.tools.length === 0 && (
                        <p className="text-[11px] text-muted-foreground">{ts('noTools')}</p>
                      )}
                    </div>
                  </CollapsibleContent>
                </Collapsible>

                {/* SKILL.md Preview */}
                {agent.skillContent && (
                  <Collapsible open={skillExpanded} onOpenChange={setSkillExpanded}>
                    <CollapsibleTrigger className="flex items-center gap-2 text-xs font-medium w-full hover:text-foreground transition-colors">
                      <Star className="size-3 text-primary" />
                      {ts('skillGuide')}
                      <ChevronDown className={`size-3 ml-auto transition-transform ${skillExpanded ? 'rotate-180' : ''}`} />
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <div className="mt-2">
                        <pre className="text-[10px] leading-relaxed bg-muted/30 rounded-md border border-border/40 p-3 max-h-64 overflow-y-auto whitespace-pre-wrap break-words">
                          {agent.skillContent}
                        </pre>
                      </div>
                    </CollapsibleContent>
                  </Collapsible>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </CardContent>
    </Card>
  )
}
