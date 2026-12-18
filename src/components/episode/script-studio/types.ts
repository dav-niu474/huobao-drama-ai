import type { EpisodeDetail } from '@/lib/store'
import type { NovelImportResult } from '@/components/episode/novel-import-card'

export interface ParsedScene {
  label: string
  name: string
  time: string
  raw: string
  startIndex: number
}

export type ReadLine =
  | { kind: 'blank' }
  | { kind: 'scene-sep' }
  | { kind: 'minor-sep' }
  | { kind: 'header'; label: string; rest: string }
  | { kind: 'os'; text: string }
  | { kind: 'meta'; text: string }
  | { kind: 'action'; text: string }
  | { kind: 'paren'; text: string }
  | { kind: 'dialogue'; name: string; colon: string; speech: string }
  | { kind: 'plain'; text: string }

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface ScriptStudioProps {
  episode: EpisodeDetail | null
  episodeLoading: boolean
  scriptContent: string
  onScriptContentChange: (v: string) => void
  onSaveDraft: () => Promise<void>
  onGenerate: (opts: { duration: string; instruction: string }) => Promise<void>
  generating: boolean
  saving: boolean
  rawContent: string
  onGoSettings: () => void
  /** 所属项目 ID；与 onNovelSplitDone 同时提供时，空态内嵌「导入小说」卡片 */
  dramaId?: string
  /** 小说分集完成回调（父级负责刷新剧集并切到新第一集） */
  onNovelSplitDone?: (result: NovelImportResult) => void | Promise<void>
}
