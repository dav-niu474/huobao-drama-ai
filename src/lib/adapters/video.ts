import type { VideoProviderAdapter } from './types'
import { MiniMaxVideoAdapter } from './video-providers/minimax'
import { VolcEngineVideoAdapter } from './video-providers/volcengine'
import { ViduVideoAdapter } from './video-providers/vidu'
import { AliVideoAdapter } from './video-providers/ali'
import { SCnetVideoAdapter } from './video-providers/scnet'
import { AgnesVideoAdapter } from './video-providers/agnes'

export { MiniMaxVideoAdapter, VolcEngineVideoAdapter, ViduVideoAdapter, AliVideoAdapter, SCnetVideoAdapter, AgnesVideoAdapter }

export const videoAdapters: Record<string, VideoProviderAdapter> = {
  agnes: new AgnesVideoAdapter(),
  minimax: new MiniMaxVideoAdapter(),
  volcengine: new VolcEngineVideoAdapter(),
  vidu: new ViduVideoAdapter(),
  ali: new AliVideoAdapter(),
  scnet: new SCnetVideoAdapter(),
}

export function getVideoAdapter(provider: string): VideoProviderAdapter {
  return videoAdapters[provider] || videoAdapters['minimax']
}
