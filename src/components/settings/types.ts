import type { useSettingsView } from './use-settings-view'

export type SettingsViewState = ReturnType<typeof useSettingsView>

/** Protocol used by a provider when making model requests. */
export type ProviderProtocol = 'openai' | 'anthropic' | 'custom'

/** Capabilities advertised by an individual provider model. */
export type ProviderModelCapability = 'llm' | 'image' | 'video' | 'tts'

export interface EditableProviderModel {
  id: string
  name: string
  capabilities: ProviderModelCapability[]
}
