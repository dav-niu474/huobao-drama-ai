'use client'

import type { SettingsViewState } from './types'

import { getTypeTagColor } from '@/lib/model-type-detection'
import type { AiCategory } from '@/lib/api'
import { enabledModelsForCapability, encodeModelSelection } from '@/lib/provider-models'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Badge } from '@/components/ui/badge'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import { BudgetPanel } from '@/components/budget-panel'
import { PlatformConfig } from '@/components/publish/platform-config'
import { Key, Cpu, Save, Loader2, CheckCircle2, XCircle, Eye, EyeOff, Info, Wifi, Bot, Plug, Settings, Globe, RefreshCw, Check } from 'lucide-react'
import { AgentConfigCard } from './agent-config-card'
import { ProviderDetailView } from './provider-detail'

export function SettingsContent({ settings }: { settings: SettingsViewState }) {
  const { settingsTab, addingCustom, editingProvider, handleCancelEdit, tc, editName, setEditName, editBaseUrl, setEditBaseUrl, editApiKey, setEditApiKey, editShowKey, setEditShowKey, editProtocol, setEditProtocol, discovering, handleDiscoverModels, discoverError, discoveredModels, editModel, setEditModel, handleModelTypeChange, handleModelEnabledChange, handleAddManualModel, manualModelId, setManualModelId, manualModelCapability, setManualModelCapability, customTestResult, testingCustom, handleTestCustomConnection, handleSaveCustom, selectedProviderKey, providersData, userProvidersData, PROVIDER_PRESETS, isAdmin, handleSaveProvider, handleSaveUserProvider, handleEditProvider, handleTestConnection, handleDeleteUserProvider, savingUserProvider, ts, agentsList, agentSaving, handleSaveAgent, workspaceModels, setWorkspaceModel, selectWorkspaceModel, presetsData } = settings

  return (
    <>
          {/* ============================================================ */}
          {/* Right Column — Detail Panel / Edit Form / Other tabs         */}
          {/* ============================================================ */}
          <div className="flex-1 overflow-y-auto min-w-0">
            {/* ---- PROVIDERS TAB ---- */}
            {settingsTab === 'providers' && (
              <div className="p-6 max-w-3xl">
                {addingCustom || editingProvider ? (
                  /* ===== Edit / Add Custom Provider Form ===== */
                  <div className="space-y-5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-lg font-semibold">
                        {addingCustom ? 'Add Custom Provider' : 'Edit Provider'}
                      </h2>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleCancelEdit}
                        className="text-muted-foreground hover:text-foreground"
                      >
                        {tc('cancel')}
                      </Button>
                    </div>

                    {/* Name */}
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium flex items-center gap-1.5">
                        <Bot className="size-3" />
                        Provider Name
                      </Label>
                      <Input
                        placeholder="My Custom Provider"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="bg-muted/30 border-border/50"
                      />
                    </div>

                    {/* Base URL */}
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium flex items-center gap-1.5">
                        <Globe className="size-3" />
                        Base URL
                      </Label>
                      <Input
                        placeholder="https://api.example.com/v1"
                        value={editBaseUrl}
                        onChange={(e) => setEditBaseUrl(e.target.value)}
                        className="bg-muted/30 border-border/50"
                      />
                      {editBaseUrl && (
                        <p className="text-[10px] text-muted-foreground truncate">
                          Models endpoint: <code className="bg-muted/50 px-1 rounded">
                            {editBaseUrl.endsWith('/models') ? editBaseUrl : `${editBaseUrl.replace(/\/$/, '')}/models`}
                          </code>
                        </p>
                      )}
                    </div>

                    {/* API Key */}
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium flex items-center gap-1.5">
                        <Key className="size-3" />
                        API Key
                      </Label>
                      <div className="relative">
                        <Input
                          type={editShowKey ? 'text' : 'password'}
                          placeholder="sk-..."
                          value={editApiKey}
                          onChange={(e) => setEditApiKey(e.target.value)}
                          className="bg-muted/30 border-border/50 pr-10"
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setEditShowKey(!editShowKey)}
                          className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                        >
                          {editShowKey ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                        </Button>
                      </div>
                    </div>

                    {/* Model Discovery Protocol */}
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium flex items-center gap-1.5">
                        <Cpu className="size-3" />
                        Model Discovery Protocol
                      </Label>
                      <div className="flex gap-2">
                        {(['openai', 'anthropic', 'custom'] as const).map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setEditProtocol(p)}
                            className={`px-3 py-1.5 rounded-md text-xs border transition-colors ${
                              editProtocol === p
                                ? 'border-primary/50 bg-primary/10 text-primary'
                                : 'border-border/40 bg-muted/20 text-muted-foreground hover:text-foreground hover:bg-muted/40'
                            }`}
                          >
                            {p === 'openai'
                              ? 'OpenAI Compatible'
                              : p === 'anthropic'
                                ? 'Anthropic'
                                : 'Custom'}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Discover Models button */}
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleDiscoverModels}
                        disabled={discovering || !editBaseUrl || !editApiKey}
                        className="gap-1.5"
                      >
                        {discovering ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="size-3.5" />
                        )}
                        Discover Models
                      </Button>
                      {discoverError && (
                        <span className="text-[11px] text-destructive">{discoverError}</span>
                      )}
                    </div>

                    {/* Model List */}
                    {discoveredModels.length > 0 && (
                      <div className="space-y-1.5">
                        <Label className="text-xs font-medium">
                          Models ({discoveredModels.filter(m => m.enabled).length} enabled / {discoveredModels.length})
                        </Label>
                        <div className="rounded-md border border-border/40 bg-muted/20 divide-y divide-border/30 max-h-80 overflow-y-auto">
                          {discoveredModels.map((m) => {
                            const tagColor = getTypeTagColor((m.capabilities[0] === 'llm' ? 'text' : m.capabilities[0] === 'tts' ? 'audio' : m.capabilities[0]) as 'text' | 'image' | 'video' | 'audio')
                            return (
                            <div
                              key={m.id}
                              className="flex items-center gap-2 px-3 py-1.5 hover:bg-muted/40"
                            >
                              <input aria-label={'启用 ' + m.id} type="checkbox" checked={m.enabled} onChange={e => handleModelEnabledChange(m.id, e.target.checked)} />
                              <button
                                type="button"
                                onClick={() => setEditModel(m.id)}
                                className="flex-1 text-left text-xs min-w-0"
                              >
                                <span className="font-mono truncate">{m.id}</span>
                              </button>
                              {/* Type selector — user can override auto-detected type */}
                              <Select
                                value={m.capabilities[0]}
                                onValueChange={(v) => handleModelTypeChange(m.id, v)}
                              >
                                <SelectTrigger className={`h-6 w-24 text-[9px] px-1 ${tagColor.bg} ${tagColor.text} ${tagColor.border} border`}>
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="llm">LLM</SelectItem>
                                  <SelectItem value="image">IMAGE</SelectItem>
                                  <SelectItem value="video">VIDEO</SelectItem>
                                  <SelectItem value="tts">TTS</SelectItem>
                                </SelectContent>
                              </Select>
                              {editModel === m.id && (
                                <Badge className="text-[9px] px-1 py-0 bg-primary/10 text-primary border-primary/20 shrink-0">
                                  DEFAULT
                                </Badge>
                              )}
                            </div>
                            )
                          })}
                        </div>
                        {editModel && (
                          <p className="text-[10px] text-muted-foreground">
                            Default model: <code className="bg-muted/50 px-1 rounded">{editModel}</code>
                          </p>
                        )}
                      </div>
                    )}

                    {discoveredModels.length === 0 && (
                      <p className="text-[11px] text-muted-foreground">
                        填好 API Key 后点「Discover Models」拉取最新可用模型，勾选要启用的；也可以在下面手填添加。
                      </p>
                    )}

                    {/* Manual model add — for providers without a /models endpoint */}
                    <div className="flex items-center gap-2">
                      <Input
                        placeholder="手填模型 ID，如 my-model-v1"
                        value={manualModelId}
                        onChange={(e) => setManualModelId(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddManualModel() } }}
                        className="bg-muted/30 border-border/50 h-8 text-xs flex-1"
                      />
                      <Select value={manualModelCapability} onValueChange={(v) => setManualModelCapability(v as 'llm' | 'image' | 'video' | 'tts')}>
                        <SelectTrigger className="h-8 w-24 text-[10px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="llm">语言</SelectItem>
                          <SelectItem value="image">图片</SelectItem>
                          <SelectItem value="video">视频</SelectItem>
                          <SelectItem value="tts">配音</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button type="button" variant="outline" size="sm" onClick={handleAddManualModel} disabled={!manualModelId.trim()}>
                        添加模型
                      </Button>
                    </div>

                    {/* Test result */}
                    {customTestResult && (
                      <div
                        className={`flex items-start gap-2 p-2.5 rounded-md border text-xs ${
                          customTestResult.success
                            ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400'
                            : 'border-destructive/30 bg-destructive/5 text-destructive'
                        }`}
                      >
                        {customTestResult.success ? (
                          <CheckCircle2 className="size-3.5 flex-shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="size-3.5 flex-shrink-0 mt-0.5" />
                        )}
                        <div className="flex-1 min-w-0">
                          <span className="font-medium">
                            {customTestResult.success ? '连接成功' : '连接失败'}
                          </span>
                          {customTestResult.message && (
                            <span className="text-muted-foreground ml-1">
                              · {customTestResult.message}
                            </span>
                          )}
                          {customTestResult.error && (
                            <p className="break-all mt-0.5">{customTestResult.error}</p>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Action buttons */}
                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/30">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleTestCustomConnection}
                        disabled={testingCustom || !editBaseUrl || !editApiKey}
                        className="gap-1.5"
                      >
                        {testingCustom ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Wifi className="size-3.5" />
                        )}
                        Test Connection
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleSaveCustom}
                        disabled={!editName.trim() || !editApiKey.trim()}
                        className="gap-1.5"
                      >
                        <Save className="size-3.5" />
                        Save
                      </Button>
                    </div>
                  </div>
                ) : selectedProviderKey ? (
                  /* ===== Provider Detail View ===== */
                  <ProviderDetailView
                    providerKey={selectedProviderKey}
                    providersData={providersData}
                    userProvidersData={userProvidersData}
                    presets={PROVIDER_PRESETS}
                    isAdmin={isAdmin}
                    onSave={async (data) => {
                      if (isAdmin) {
                        await handleSaveProvider({
                          category: data.category, provider: data.provider, name: data.name,
                          apiKey: data.apiKey || providersData[data.category]?.find((p) => p.provider === data.provider)?.apiKey || '',
                          baseUrl: data.baseUrl, model: data.model, protocol: data.protocol, models: data.models, imageUnitPrice: data.imageUnitPrice, imagePriceCurrency: data.imagePriceCurrency, isActive: true,
                        })
                      } else {
                        await handleSaveUserProvider({
                          ...data,
                          protocol: data.protocol, models: data.models,
                          apiKey: data.apiKey || userProvidersData[data.category]?.find((p) => p.provider === data.provider)?.apiKey || '',
                          isActive: true,
                        })
                      }
                    }}
                    onEdit={handleEditProvider}
                    onTest={async () => {
                      const [category, provider] = selectedProviderKey.split(':') as [AiCategory, string]
                      return handleTestConnection(category, provider)
                    }}
                    onDelete={async () => {
                      const [category, provider] = selectedProviderKey.split(':') as [AiCategory, string]
                      await handleDeleteUserProvider({ category, provider })
                    }}
                    savingUserProvider={savingUserProvider}
                  />
                ) : (
                  /* ===== Empty state — no provider selected ===== */
                  <div className="flex items-center justify-center py-20">
                    <div className="text-center space-y-3 max-w-sm">
                      <div className="size-12 rounded-full bg-muted/40 flex items-center justify-center mx-auto">
                        <Plug className="size-6 text-muted-foreground/50" />
                      </div>
                      <h3 className="text-sm font-medium">Select a Provider</h3>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        Choose a provider from the list to view its connection details and models, or click "Add Custom Provider" to configure a new one.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ---- AGENTS TAB ---- */}
            {settingsTab === 'agents' && isAdmin && (
              <div className="p-6 max-w-3xl space-y-4">
                <div className="flex items-center gap-2">
                  <Bot className="size-4 text-primary" />
                  <h2 className="text-base font-bold">{ts('agentConfig')}</h2>
                  <Badge variant="secondary" className="text-[10px]">
                    {ts('agentCount', { count: agentsList.length })}
                  </Badge>
                </div>
                <div className="space-y-3">
                  {agentsList.map((agent) => (
                    <AgentConfigCard
                      key={agent.agentType}
                      agent={agent}
                      saving={agentSaving === agent.agentType}
                      onSave={handleSaveAgent}
                    />
                  ))}
                  {agentsList.length === 0 && (
                    <div className="flex items-center justify-center py-12">
                      <div className="text-center">
                        <Bot className="size-10 text-muted-foreground/30 mx-auto mb-3" />
                        <p className="text-sm text-muted-foreground">{ts('loadingAgentConfig')}</p>
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex items-start gap-2 p-3 rounded-lg bg-muted/20 border border-border/30">
                  <Info className="size-3.5 text-muted-foreground mt-0.5 flex-shrink-0" />
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    {ts('agentDescription')}
                  </p>
                </div>
              </div>
            )}

            {/* ---- MODELS TAB ---- */}
            {settingsTab === 'models' && (
              <div className="p-6 max-w-3xl mx-auto">
                {/* Header */}
                <div className="mb-6">
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Models</p>
                  <h2 className="text-2xl font-serif">按用途选择模型</h2>
                  <p className="text-sm text-muted-foreground mt-1">这里只显示已配置供应商中对应能力的模型。</p>
                </div>

                {/* Collect all configured models per category */}
                {(() => {
                  const allProviderRecords = [...Object.values(providersData).flat(), ...Object.values(userProvidersData).flat()]
                  const getModels = (cat: AiCategory) => enabledModelsForCapability(allProviderRecords, cat)

                  const videoModels = getModels('video')
                  const imageModels = getModels('image')
                  const textModels = getModels('llm')
                  // Legacy bare model ids display as their owning provider's encoded selection.
                  const selectValue = (cat: AiCategory, models: typeof textModels) => {
                    const raw = workspaceModels?.[cat] || ''
                    if (!raw || raw.includes('::')) return raw
                    const owner = models.find(m => m.id === raw)
                    return owner ? encodeModelSelection(owner.provider, owner.id) : raw
                  }

                  return (
                    <>
                      {/* Video Channel */}
                      <div className="rounded-lg border border-border/50 bg-card/50 p-5 mb-4">
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-3">Video Channel</p>
                        <h3 className="text-sm font-medium mb-3">默认视频模型</h3>
                        {videoModels.length > 0 ? (
                          <Select
                            value={selectValue('video', videoModels)}
                            onValueChange={(v) => selectWorkspaceModel('video', v)}
                          >
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder="选择视频模型" />
                            </SelectTrigger>
                            <SelectContent>
                              {videoModels.map(m => (
                                <SelectItem key={m.id} value={encodeModelSelection(m.provider, m.id)}>
                                  {m.providerName} · {m.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <p className="text-xs text-muted-foreground">暂无可用模型，请先到 Providers 添加并配置支持视频的供应商。</p>
                        )}
                      </div>

                      {/* Image Channel */}
                      <div className="rounded-lg border border-border/50 bg-card/50 p-5 mb-4">
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-3">Image Channel</p>
                        <h3 className="text-sm font-medium mb-3">默认图片模型</h3>
                        {imageModels.length > 0 ? (
                          <Select
                            value={selectValue('image', imageModels)}
                            onValueChange={(v) => selectWorkspaceModel('image', v)}
                          >
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder="选择图片模型" />
                            </SelectTrigger>
                            <SelectContent>
                              {imageModels.map(m => (
                                <SelectItem key={m.id} value={encodeModelSelection(m.provider, m.id)}>
                                  {m.providerName} · {m.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <p className="text-xs text-muted-foreground">暂无可用模型，请先到 Providers 添加并配置支持图片的供应商。</p>
                        )}
                      </div>

                      {/* Text Channel */}
                      <div className="rounded-lg border border-border/50 bg-card/50 p-5">
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-3">Text Channel</p>
                        <h3 className="text-sm font-medium mb-1">文本模型</h3>
                        <p className="text-xs text-muted-foreground mb-4">按任务类型配置文本模型，留空则自动选择。</p>

                        <div className="space-y-4">
                          <div>
                            <label className="text-xs text-muted-foreground mb-1.5 block">剧本生成 (Script Generation)</label>
                            {textModels.length > 0 ? (
                              <Select
                                value={selectValue('llm', textModels)}
                                onValueChange={(v) => selectWorkspaceModel('llm', v)}
                              >
                                <SelectTrigger className="w-full">
                                  <SelectValue placeholder="自动选择" />
                                </SelectTrigger>
                                <SelectContent>
                                  {textModels.map(m => (
                                  <SelectItem key={m.providerName + ':' + m.id} value={encodeModelSelection(m.provider, m.id)}>
                                      {m.providerName} · {m.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            ) : (
                              <p className="text-xs text-muted-foreground">暂无可用模型，请先到 Providers 添加并配置支持语言的供应商。</p>
                            )}
                          </div>

                          <div>
                            <label className="text-xs text-muted-foreground mb-1.5 block">配音合成 (TTS)</label>
                            {(() => {
                              const ttsModels = getModels('tts')
                              return ttsModels.length > 0 ? (
                                <Select
                                  value={selectValue('tts', ttsModels)}
                                  onValueChange={(v) => selectWorkspaceModel('tts', v)}
                                >
                                  <SelectTrigger className="w-full">
                                    <SelectValue placeholder="自动选择" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {ttsModels.map(m => (
                                      <SelectItem key={m.id} value={encodeModelSelection(m.provider, m.id)}>
                                        {m.providerName} · {m.name}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              ) : (
                                <p className="text-xs text-muted-foreground">暂无可用模型，请先到 Providers 添加并配置支持配音的供应商。</p>
                              )
                            })()}
                          </div>
                        </div>
                      </div>
                    </>
                  )
                })()}
              </div>
            )}

            {/* ---- USAGE TAB ---- */}
            {settingsTab === 'usage' && (
              <div className="p-6">
                <BudgetPanel />
              </div>
            )}

            {/* ---- API KEYS TAB ---- */}
            {settingsTab === 'apikeys' && (
              <div className="p-6">
                <PlatformConfig />
              </div>
            )}

            {/* ---- ABOUT TAB ---- */}
            {settingsTab === 'about' && (
              <div className="p-6 max-w-2xl space-y-4">
                <div className="flex items-center gap-2">
                  <Info className="size-4 text-primary" />
                  <h2 className="text-base font-bold">About</h2>
                </div>
                <Card className="border-border/50">
                  <CardContent className="p-5 space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="size-10 rounded bg-primary/10 flex items-center justify-center">
                        <Settings className="size-5 text-primary" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold">StarStage-drama-ai</p>
                        <p className="text-xs text-muted-foreground">AI-powered drama production platform</p>
                      </div>
                    </div>
                    <Separator />
                    <div className="space-y-2 text-xs">
                      <div className="flex items-start gap-2">
                        <Info className="size-3.5 text-muted-foreground mt-0.5 flex-shrink-0" />
                        <p className="text-muted-foreground leading-relaxed">
                          {isAdmin ? ts('adminKeyInfo') : ts('userKeyInfo')}
                        </p>
                      </div>
                      <div className="flex items-start gap-2">
                        <Info className="size-3.5 text-muted-foreground mt-0.5 flex-shrink-0" />
                        <p className="text-muted-foreground leading-relaxed">
                          {ts('configCompleteHint')}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
          )}
          </div>
    </>
  )
}
