import type { RefObject } from 'react'
import type { Storyboard } from '@/lib/store'
import type { ComposePanelProps } from '../types'

export type ComposePanelChildProps = Pick<ComposePanelProps,
  | 'aiLoading'
  | 'composing'
  | 'composingAll'
  | 'batchProgress'
  | 'exporting'
  | 'perms'
  | 'episodeVideoUrl'
  | 'episodeDuration'
  | 'merging'
  | 'ffmpegAvailable'
  | 'handleComposeShot'
  | 'handleComposeAll'
  | 'handleStartPreview'
  | 'handlePreviewEnded'
  | 'handleExport'
  | 'handleServerMerge'
  | 'setPreviewMode'
  | 'setCurrentPreviewShot'
>

export interface ComposeStats {
  totalShots: number
  shotsWithImage: number
  shotsWithVideo: number
  shotsWithTts: number
  shotsComposed: number
  shotsWithDialogue: number
  videoShots: Storyboard[]
  browserVideoShots: Storyboard[]
  pipelinePercent: number
}

export interface BrowserMergeState {
  browserMerging: boolean
  browserProgress: string
  browserMessage: string
  handleBrowserMerge: () => Promise<void>
}

export interface SequencePreviewProps {
  previewMode: boolean
  currentPreviewShot: number
  videoShots: Storyboard[]
  currentPreviewStoryboard?: Storyboard
  previewVideoRef: RefObject<HTMLVideoElement | null>
  previewAudioRef: RefObject<HTMLAudioElement | null>
  handlePreviewEnded: () => void
  setPreviewMode: (v: boolean) => void
  setCurrentPreviewShot: (v: number | ((prev: number) => number)) => void
}
