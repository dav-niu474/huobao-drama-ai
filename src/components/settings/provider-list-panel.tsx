'use client'

import type { SettingsViewState } from './types'

import type { AiCategory } from '@/lib/api'
import { Check, Plus, Server } from 'lucide-react'
import { CATEGORY_META } from './shared'

export function ProviderListPanel({ settings }: { settings: SettingsViewState }) {
  const { settingsTab, setSettingsTab, isAdmin, selectedProviderKey, setSelectedProviderKey, PROVIDER_PRESETS, userProvidersData, getPresetStatus, ts, handleCancelEdit, handleAddCustom } = settings

  return (
    <>
          {/* ============================================================ */}
          {/* Middle Column — Provider List (only for "providers" tab)     */}
          {/* ============================================================ */}
          {settingsTab === 'providers' && (
            <div className="w-72 border-r border-border/50 shrink-0 overflow-y-auto hidden lg:block">
              {/* Preset Providers section */}
              <div className="p-3 border-b border-border/50 sticky top-0 bg-background/80 backdrop-blur-md z-10">
                <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Preset Providers
                </h3>
              </div>
              <div className="p-2 space-y-3">
                {(Object.keys(PROVIDER_PRESETS) as AiCategory[]).map((category) => {
                  const meta = CATEGORY_META[category]
                  const presets = PROVIDER_PRESETS[category]
                  return (
                    <div key={category}>
                      <div className="flex items-center gap-1.5 px-2 py-1">
                        <span className="text-primary/80">{meta.icon}</span>
                        <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
                          {ts(meta.labelKey)}
                        </p>
                      </div>
                      <div className="space-y-0.5">
                        {presets.map((preset) => {
                          const key = `${category}:${preset.provider}`
                          const isSelected = selectedProviderKey === key
                          const status = getPresetStatus(category, preset.provider)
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
                          )
                        })}
                      </div>
                    </div>
                  )
                })}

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
                    {(Object.keys(userProvidersData) as AiCategory[]).flatMap((category) => {
                      const presets = PROVIDER_PRESETS[category]
                      return (userProvidersData[category] ?? [])
                        .filter((up) => !presets.some((p) => p.provider === up.provider))
                        .map((up) => {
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
                        })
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
