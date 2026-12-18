// Public facade for AI configuration and client APIs.
export * from './ai-config/shared'
export * from './ai-config/providers'
export * from './ai-config/client'
export * from './ai-config/resolution'
export type { AiCategory, ModelOption, ProviderPreset } from '@/lib/provider-presets'
export { PROVIDER_PRESETS } from '@/lib/provider-presets'
