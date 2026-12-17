import type { ImageProviderAdapter } from './types'
import { OpenAIImageAdapter } from './image-providers/openai'
import { GeminiImageAdapter } from './image-providers/gemini'
import { MiniMaxImageAdapter } from './image-providers/minimax'
import { VolcEngineImageAdapter } from './image-providers/volcengine'
import { AliImageAdapter } from './image-providers/ali'

export { OpenAIImageAdapter, GeminiImageAdapter, MiniMaxImageAdapter, VolcEngineImageAdapter, AliImageAdapter }

export const imageAdapters: Record<string, ImageProviderAdapter> = {
  openai: new OpenAIImageAdapter(),
  chatfire: new OpenAIImageAdapter(),
  gemini: new GeminiImageAdapter(),
  minimax: new MiniMaxImageAdapter(),
  volcengine: new VolcEngineImageAdapter(),
  ali: new AliImageAdapter(),
}

export function getImageAdapter(provider: string): ImageProviderAdapter {
  return imageAdapters[provider] || imageAdapters['openai']
}
