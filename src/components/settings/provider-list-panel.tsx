'use client'

import type { SettingsViewState } from './types'

import { Check, ExternalLink, Plus, Server } from 'lucide-react'
import { SUPPLIER_PRESETS } from '@/lib/provider-presets'

export function ProviderListPanel({ settings }: { settings: SettingsViewState }) {
  const { settingsTab, selectedProviderKey, setSelectedProviderKey, PROVIDER_PRESETS, userProvidersData, getPresetStatus, handleCancelEdit, handleAddCustom } = settings
  const presetEntries = SUPPLIER_PRESETS.map(preset => ({
    category: (Object.entries(PROVIDER_PRESETS).find(([, presets]) => presets.some(item => item.provider === preset.provider))?.[0] || 'llm') as keyof typeof PROVIDER_PRESETS,
    preset,
  }))
  const customEntries = Object.entries(userProvidersData).flatMap(([category, providers]) => {
    return (providers ?? [])
      .filter((provider) => !SUPPLIER_PRESETS.some((preset) => preset.provider === provider.provider))
      .map((provider) => ({ category, provider }))
  }).flat().filter((entry, index, list) => list.findIndex(item => item.provider.provider === entry.provider.provider) === index)

  return (
    <>
          {/* ============================================================ */}
          {/* Middle Column — Provider List (only for "providers" tab)     */}
          {/* ============================================================ */}
          {settingsTab === 'providers' && (
            <div className="w-72 border-r border-border/50 shrink-0 overflow-y-auto hidden lg:block">
              {/* Providers share one list; categories remain in the key for legacy data compatibility. */}
              <div className="p-3 border-b border-border/50 sticky top-0 bg-background/80 backdrop-blur-md z-10">
                <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Providers
                </h3>
              </div>
              <div className="p-2 space-y-3">
                <div className="space-y-0.5">
                  {presetEntries.map(({ category, preset }) => {
                    const key = `${category}:${preset.provider}`
                    const isSelected = selectedProviderKey === key
                    const status = getPresetStatus(category as keyof typeof PROVIDER_PRESETS, preset.provider)
                    return (
                          <div key={key} className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedProviderKey(key)
                                handleCancelEdit()
                              }}
                              className={`flex-1 min-w-0 flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs transition-colors text-left ${
                                isSelected
                                  ? 'bg-primary/10 text-primary'
                                  : 'text-foreground hover:bg-muted/40'
                              }`}
                            >
                              <span
                                className={`inline-block size-1.5 rounded-full flex-shrink-0 ${
                                  status === 'connected'
                                    ? 'bg-emerald-500'
                                    : status === 'has-key'
                                      ? 'bg-amber-500'
                                      : 'bg-muted-foreground/30'
                                }`}
                              />
                              <span className="flex-1 truncate">
                                {preset.name}
                              </span>
                              {isSelected && (
                                <Check className="size-3 text-primary flex-shrink-0" />
                              )}
                            </button>
                            {preset.signupUrl && (
                              <a href={preset.signupUrl} target="_blank" rel="noopener noreferrer" title={`注册 ${preset.name} 获取 API Key`} aria-label={`注册 ${preset.name} 获取 API Key`} className="p-1 rounded text-muted-foreground hover:text-primary hover:bg-muted/40 flex-shrink-0">
                                <ExternalLink className="size-3" />
                              </a>
                            )}
                          </div>
                    )
                  })}
                </div>

                {/* Custom providers section */}
                <div>
                  <div className="flex items-center gap-1.5 px-2 py-1 mt-2">
                    <Server className="size-3 text-muted-foreground" />
                    <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
                      Custom
                    </p>
                  </div>
                  <div className="space-y-0.5">
                    {/* Show user providers that are custom (don't match a preset) */}
                    {customEntries.map(({ category, provider: up }) => {
                          const key = `${category}:${up.provider}`
                          const isSelected = selectedProviderKey === key
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => {
                                setSelectedProviderKey(key)
                                handleCancelEdit()
                              }}
                              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs transition-colors text-left ${
                                isSelected
                                  ? 'bg-primary/10 text-primary'
                                  : 'text-foreground hover:bg-muted/40'
                              }`}
                            >
                              <span className="inline-block size-1.5 rounded-full bg-emerald-500 flex-shrink-0" />
                              <span className="flex-1 truncate">
                                {up.name || up.provider}
                              </span>
                              {isSelected && (
                                <Check className="size-3 text-primary flex-shrink-0" />
                              )}
                            </button>
                          )
                    })}
                    {/* Add Custom Provider button */}
                    <button
                      type="button"
                      onClick={handleAddCustom}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 mt-1 rounded-md text-xs text-muted-foreground hover:text-foreground hover:bg-muted/40 border border-dashed border-border/60 transition-colors"
                    >
                      <Plus className="size-3 flex-shrink-0" />
                      <span>Add Custom Provider</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
    </>
  )
}
