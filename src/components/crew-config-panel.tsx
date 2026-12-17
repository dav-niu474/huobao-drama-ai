'use client'

import { useRef, useState } from 'react'
import { CREW } from '@starstage/agent-core/crew'
import { useToast } from '@/hooks/use-toast'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import {
  defaultCrewConfig,
  exportCrewConfig,
  importCrewConfig,
  loadCrewConfig,
  mergeWithDefaults,
  saveCrewConfig,
  type CrewAgentConfig,
  type CrewConfig,
} from '@/lib/crew-config'
import { ChevronDown, Download, FileJson2, RotateCcw, Settings2, ShieldCheck, Sparkles, Wrench } from 'lucide-react'

interface CrewPanelAgent {
  id: string
  role: string
  skills: string[]
  tools: Array<{ name: string; description: string }>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function getCrewPanelAgents(): CrewPanelAgent[] {
  const crew: unknown = CREW
  if (!Array.isArray(crew)) return []

  return crew.flatMap((entry): CrewPanelAgent[] => {
    if (!isRecord(entry) || typeof entry.id !== 'string' || entry.id.length === 0) return []
    const skills = Array.isArray(entry.skills)
      ? entry.skills.filter((skill): skill is string => typeof skill === 'string')
      : []
    const tools = Array.isArray(entry.tools)
      ? entry.tools.flatMap((tool): CrewPanelAgent['tools'] => {
        if (!isRecord(tool) || typeof tool.name !== 'string') return []
        return [{ name: tool.name, description: typeof tool.description === 'string' ? tool.description : '' }]
      })
      : []
    return [{
      id: entry.id,
      role: typeof entry.role === 'string' ? entry.role : entry.id,
      skills: [...new Set(skills)],
      tools,
    }]
  })
}

const CREW_AGENTS = getCrewPanelAgents()
export function CrewConfigPanel() {
  const { toast } = useToast()
  const [config, setConfig] = useState<CrewConfig>(() => loadCrewConfig())
  const [openAgents, setOpenAgents] = useState<Record<string, boolean>>({})
  const [jsonText, setJsonText] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  const commit = (nextConfig: CrewConfig, message = '剧组配置已保存') => {
    const next = mergeWithDefaults(nextConfig)
    setConfig(next)
    saveCrewConfig(next)
    toast({ title: message })
  }

  const updateAgent = (
    agentId: string,
    update: (current: CrewAgentConfig) => CrewAgentConfig,
  ) => {
    const currentAgent = config.agents[agentId]
    if (!currentAgent) return
    commit({
      ...config,
      agents: { ...config.agents, [agentId]: update(currentAgent) },
    })
  }

  const setMode = (mode: CrewConfig['mode']) => {
    if (mode !== config.mode) commit({ ...config, mode })
  }

  const resetToDefaults = () => commit(defaultCrewConfig(), '已恢复一键默认配置')

  const applyJson = (text: string) => {
    try {
      const imported = importCrewConfig(text)
      setJsonText(exportCrewConfig(imported))
      commit(imported, '剧组配置导入成功')
    } catch (error) {
      toast({
        title: '导入失败',
        description: error instanceof Error ? error.message : '请检查 JSON 内容。',
        variant: 'destructive',
      })
    }
  }

  const downloadCurrentConfig = () => {
    const text = exportCrewConfig(config)
    setJsonText(text)
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'starstage-crew-config.json'
    link.click()
    URL.revokeObjectURL(url)
    toast({ title: '配置 JSON 已下载' })
  }

  const handleFileSelected = async (file?: File) => {
    if (!file) return
    try {
      const text = await file.text()
      setJsonText(text)
      applyJson(text)
    } catch {
      toast({ title: '读取文件失败', description: '请确认文件可正常读取。', variant: 'destructive' })
    }
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const enabledAgentCount = CREW_AGENTS.filter(agent => config.agents[agent.id]?.enabled).length

  return (
    <section className="space-y-3 text-foreground">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex size-8 items-center justify-center rounded-md border border-primary/20 bg-primary/10 text-primary">
            <Settings2 className="size-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold">星幕剧场 · 剧组配置</h2>
            <p className="text-[11px] text-muted-foreground">配置 Agent、供应商和生成预算</p>
          </div>
        </div>
        <Badge variant="outline" className="h-6 gap-1 border-border/60 px-2 text-[10px] font-normal">
          <span className="size-1.5 rounded-full bg-emerald-500" />
          {enabledAgentCount}/{CREW_AGENTS.length} 个 Agent 已启用
        </Badge>
      </div>
      <div className="rounded-md border border-amber-500/30 bg-amber-500/5 px-2.5 py-2 text-[11px] text-muted-foreground">
        剧组 Agent 需要 Anthropic/兼容端点 Key，请在「设置 → LLM 供应商」添加 Anthropic Claude 预设并启用；未配置时运行会给出引导。
      </div>

      <Tabs value={config.mode} onValueChange={(value) => {
        if (value === 'one-click' || value === 'tune' || value === 'expert') setMode(value)
      }}>
        <TabsList className="grid h-8 w-full grid-cols-3 rounded-md border border-border/50 bg-muted/40 p-0.5">
          <TabsTrigger value="one-click" className="h-full text-xs">一键</TabsTrigger>
          <TabsTrigger value="tune" className="h-full text-xs">微调</TabsTrigger>
          <TabsTrigger value="expert" className="h-full text-xs">专家</TabsTrigger>
        </TabsList>

        <TabsContent value="one-click" className="mt-3 space-y-3">
          <div className="rounded-lg border border-border/60 bg-card/70 p-3">
            <div className="mb-2 flex items-center justify-between">
              <div>
                <h3 className="text-xs font-semibold">剧组阵容</h3>
                <p className="mt-0.5 text-[10px] text-muted-foreground">一键预置五个制作 Agent，可在微调模式分别调整。</p>
              </div>
              <Sparkles className="size-4 text-primary" />
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
              {CREW_AGENTS.map(agent => {
                const enabled = config.agents[agent.id]?.enabled ?? false
                return (
                  <div key={agent.id} className="flex min-w-0 items-center gap-2 rounded-md border border-border/40 bg-background/40 px-2.5 py-2">
                    <span className={`size-1.5 shrink-0 rounded-full ${enabled ? 'bg-emerald-500' : 'bg-muted-foreground/40'}`} />
                    <span className="truncate text-[11px]">{agent.role}</span>
                    <span className="ml-auto shrink-0 text-[9px] text-muted-foreground">{enabled ? '运行中' : '已停用'}</span>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px]">
            <div className="rounded-lg border border-border/60 bg-card/70 p-3">
              <Label htmlFor="crew-provider-chain" className="text-xs font-semibold">供应商优先链</Label>
              <p className="mb-2 mt-0.5 text-[10px] text-muted-foreground">按从左到右的顺序填写供应商 ID</p>
              <Input
                id="crew-provider-chain"
                value={config.providerChain.join(', ')}
                onChange={(event) => commit({ ...config, providerChain: event.target.value.split(',').map(item => item.trim()).filter(Boolean) })}
                className="h-8 font-mono text-xs"
                aria-label="供应商优先链"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {config.providerChain.map((provider, index) => (
                  <Badge key={`${provider}-${index}`} variant="secondary" className="h-5 gap-1 px-1.5 font-mono text-[9px]">
                    <span className="text-muted-foreground">{index + 1}</span>{provider}
                  </Badge>
                ))}
              </div>
            </div>
            <div className="rounded-lg border border-border/60 bg-card/70 p-3">
              <Label htmlFor="crew-budget" className="text-xs font-semibold">单次预算上限</Label>
              <p className="mb-2 mt-0.5 text-[10px] text-muted-foreground">留空表示不设上限</p>
              <div className="relative">
                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">$</span>
                <Input
                  id="crew-budget"
                  type="number"
                  min="0"
                  step="0.1"
                  value={config.budgetUsd ?? ''}
                  onChange={(event) => {
                    const value = event.target.value
                    const budgetUsd = value === '' ? undefined : Number(value)
                    if (budgetUsd === undefined || (Number.isFinite(budgetUsd) && budgetUsd >= 0)) {
                      commit({ ...config, budgetUsd })
                    }
                  }}
                  className="h-8 pl-6 text-xs"
                  aria-label="单次预算上限美元"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="button" variant="outline" size="sm" className="h-7 gap-1.5 text-[11px]" onClick={resetToDefaults}>
              <RotateCcw className="size-3" />恢复默认
            </Button>
          </div>
        </TabsContent>

        <TabsContent value="tune" className="mt-3">
          <div className="overflow-hidden rounded-lg border border-border/60 bg-card/50">
            {CREW_AGENTS.map((agent, index) => {
              const agentConfig = config.agents[agent.id] ?? {
                enabled: true, temperature: 0.7, skills: {}, tools: {},
              }
              const open = openAgents[agent.id] ?? false
              return (
                <div key={agent.id} className={index ? 'border-t border-border/50' : ''}>
                  <div className="flex items-center gap-2 px-3 py-2">
                    <button
                      type="button"
                      onClick={() => setOpenAgents(current => ({ ...current, [agent.id]: !open }))}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      aria-expanded={open}
                    >
                      <ChevronDown className={`size-3.5 shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} />
                      <span className="truncate text-xs font-medium">{agent.role}</span>
                      <span className="hidden truncate text-[10px] text-muted-foreground sm:inline">{agent.id}</span>
                    </button>
                    <span className="text-[10px] text-muted-foreground">{agentConfig.enabled ? '启用' : '停用'}</span>
                    <Switch
                      checked={agentConfig.enabled}
                      onCheckedChange={(enabled) => updateAgent(agent.id, current => ({ ...current, enabled }))}
                      aria-label={`${agent.role}启用状态`}
                    />
                  </div>

                  {open && (
                    <div className="grid gap-x-4 gap-y-3 border-t border-border/40 bg-background/30 px-3 py-3 md:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor={`model-${agent.id}`} className="text-[10px] text-muted-foreground">模型 ID</Label>
                        <Input
                          id={`model-${agent.id}`}
                          value={agentConfig.model ?? ''}
                          placeholder="跟随供应商默认模型"
                          onChange={(event) => updateAgent(agent.id, current => ({ ...current, model: event.target.value || undefined }))}
                          className="h-7 font-mono text-[11px]"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label className="text-[10px] text-muted-foreground">温度</Label>
                          <span className="font-mono text-[10px] text-muted-foreground">{agentConfig.temperature.toFixed(2)}</span>
                        </div>
                        <Slider
                          value={[agentConfig.temperature]}
                          min={0}
                          max={2}
                          step={0.05}
                          onValueChange={(values) => updateAgent(agent.id, current => ({ ...current, temperature: values[0] ?? current.temperature }))}
                          aria-label={`${agent.role}温度`}
                          className="py-1"
                        />
                        <div className="flex justify-between text-[9px] text-muted-foreground"><span>稳定 0</span><span>创意 2</span></div>
                      </div>

                      <div className="space-y-1.5">
                        <p className="text-[10px] font-medium text-muted-foreground">技能</p>
                        {agent.skills.length ? agent.skills.map(skillId => (
                          <label key={skillId} className="flex items-center justify-between gap-2 rounded border border-border/40 px-2 py-1.5">
                            <span className="font-mono text-[10px]">{skillId}</span>
                            <Switch
                              checked={agentConfig.skills[skillId] ?? false}
                              onCheckedChange={(enabled) => updateAgent(agent.id, current => ({
                                ...current,
                                skills: { ...current.skills, [skillId]: enabled },
                              }))}
                              aria-label={`${agent.role}技能 ${skillId}`}
                            />
                          </label>
                        )) : <p className="text-[10px] text-muted-foreground">当前 Agent 未声明技能</p>}
                      </div>

                      <div className="space-y-1.5">
                        <p className="text-[10px] font-medium text-muted-foreground">工具</p>
                        {agent.tools.length ? agent.tools.map(tool => (
                          <label key={tool.name} className="flex items-center justify-between gap-2 rounded border border-border/40 px-2 py-1.5">
                            <span className="min-w-0">
                              <span className="block truncate font-mono text-[10px]">{tool.name}</span>
                              {tool.description && <span className="block truncate text-[9px] text-muted-foreground">{tool.description}</span>}
                            </span>
                            <Switch
                              checked={agentConfig.tools[tool.name] ?? false}
                              onCheckedChange={(enabled) => updateAgent(agent.id, current => ({
                                ...current,
                                tools: { ...current.tools, [tool.name]: enabled },
                              }))}
                              aria-label={`${agent.role}工具 ${tool.name}`}
                            />
                          </label>
                        )) : <p className="text-[10px] text-muted-foreground">当前 Agent 未声明工具</p>}
                      </div>

                      <div className="space-y-1.5 md:col-span-2">
                        <Label htmlFor={`instructions-${agent.id}`} className="text-[10px] text-muted-foreground">提示词覆盖</Label>
                        <Textarea
                          id={`instructions-${agent.id}`}
                          value={agentConfig.instructionsOverride ?? ''}
                          placeholder="留空时使用 Crew 默认提示词"
                          onChange={(event) => updateAgent(agent.id, current => ({ ...current, instructionsOverride: event.target.value }))}
                          className="min-h-16 resize-y text-[11px]"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </TabsContent>

        <TabsContent value="expert" className="mt-3 space-y-3">
          <div className="rounded-lg border border-border/60 bg-card/60 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-1.5 text-xs font-semibold"><FileJson2 className="size-3.5 text-primary" />配置 JSON</h3>
                <p className="mt-0.5 text-[10px] text-muted-foreground">粘贴配置后导入，或导出当前配置以备份。</p>
              </div>
              <Button type="button" variant="outline" size="sm" className="h-7 gap-1.5 text-[10px]" onClick={downloadCurrentConfig}>
                <Download className="size-3" />下载 JSON
              </Button>
            </div>
            <Textarea
              value={jsonText}
              onChange={(event) => setJsonText(event.target.value)}
              placeholder="将剧组配置 JSON 粘贴到这里，或先导出当前配置。"
              className="min-h-44 resize-y bg-background/60 font-mono text-[10px] leading-relaxed"
              aria-label="剧组配置 JSON"
              spellCheck={false}
            />
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="sr-only"
              onChange={(event) => { void handleFileSelected(event.target.files?.[0]) }}
              aria-label="选择剧组配置 JSON 文件"
            />
            <div className="mt-2 flex flex-wrap gap-2">
              <Button type="button" size="sm" className="h-7 text-[10px]" onClick={() => applyJson(jsonText)}>应用导入</Button>
              <Button type="button" variant="outline" size="sm" className="h-7 text-[10px]" onClick={() => fileInputRef.current?.click()}>从文件导入</Button>
              <Button type="button" variant="outline" size="sm" className="h-7 text-[10px]" onClick={() => setJsonText(exportCrewConfig(config))}>填入当前配置</Button>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-lg border border-dashed border-border/70 bg-muted/10 p-3">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold"><ShieldCheck className="size-3.5 text-sky-500" />事件流与成本</h3>
              <p className="mt-1.5 text-[10px] leading-relaxed text-muted-foreground">事件流追踪、调用耗时和成本汇总将在此显示。当前为接入预留区域。</p>
              <div className="mt-2 flex gap-2">
                <Badge variant="outline" className="text-[9px]">事件流：待接入</Badge>
                <Badge variant="outline" className="text-[9px]">成本：待接入</Badge>
              </div>
            </div>
            <div className="rounded-lg border border-dashed border-border/70 bg-muted/10 p-3">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold"><Wrench className="size-3.5 text-amber-500" />MCP 接入</h3>
              <p className="mt-1.5 text-[10px] leading-relaxed text-muted-foreground">MCP 服务可为剧组提供外部工具。连接器、权限范围和服务状态将在后续接入时配置。</p>
              <Badge variant="outline" className="mt-2 text-[9px]">MCP：说明占位</Badge>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </section>
  )
}
