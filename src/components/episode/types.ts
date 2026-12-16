import type { EpisodeDetail, Character, Scene, Prop, Storyboard } from '@/lib/store'
import type { UserPermissions } from '@/hooks/use-permissions'

// ── Stage types (3-stage pipeline) ─────────────────────────────

export type StageKey = 'script' | 'production' | 'export'

// ── Pipeline step types (12 sub-steps with stage prefix) ──────

export type PipelineStepKey =
  // Script stage (5 steps)
  | 'script:raw'
  | 'script:rewrite'
  | 'script:extract'
  | 'script:voice'
  | 'script:storyboard'
  // Production stage (6 steps)
  | 'prod:chars'
  | 'prod:scenes'
  | 'prod:dubbing'
  | 'prod:shots'
  | 'prod:videos'
  | 'prod:compose'
  // Export stage (1 step)
  | 'export:merge'

// ── Production tab key ────────────────────────────────────────

export type ProdTabKey = 'chars' | 'scenes' | 'dubbing' | 'shots' | 'videos' | 'compose' | 'timeline'

// ── Pipeline step status ──────────────────────────────────────

export interface PipelineStepStatus {
  status: 'pending' | 'active' | 'completed'
  label: string
  completed: number
  total: number
  extra?: Record<string, unknown>
}

export interface PipelineStatus {
  steps: Record<PipelineStepKey, PipelineStepStatus>
  summary: {
    totalSteps: number
    completedSteps: number
    partialSteps: number
    pendingSteps: number
    overallProgress: number
    currentStep: string
  }
  ffmpegAvailable: boolean
  // Legacy compatibility fields
  pipeline?: Record<PipelineStepKey, PipelineStepStatus>
  completedSteps?: number
  totalSteps?: number
  progressPercent?: number
}

export interface PipelineStepDef {
  key: PipelineStepKey
  stepNumber: number
  label: string
  description: string
  stage: StageKey
}

// ── Stage definition (for sidebar navigation) ────────────────

export interface StageDef {
  key: StageKey
  label: string
  icon: React.ReactNode
}

// ── Voice management ──────────────────────────────────────────

export interface VoiceInfo {
  id: string
  name: string
  gender: string
  description: string
}

// ── Merge status ──────────────────────────────────────────────

export interface MergeStatus {
  canMerge: boolean
  canMergePartial: boolean
  totalShots: number
  composedShots: number
  ffmpegAvailable: boolean
  latestMerge: {
    status: string
    mergedUrl: string | null
    duration: number
  } | null
}

// ── Grid generation ───────────────────────────────────────────

export interface GridConfig {
  mode: 'first_frame' | 'first_last' | 'multi_ref'
  rows: number
  cols: number
}

export interface GridGenerationState {
  isGeneratingGrid: boolean
  isSplittingGrid: boolean
  gridConfig: GridConfig
}

// ── Batch progress ────────────────────────────────────────────

export interface BatchProgress {
  current: number
  total: number
  message: string
  /** 已失败项数（批量执行器收集） */
  failed?: number
  /** 批量取消回调（提供时进度条旁展示「取消」按钮） */
  onCancel?: () => void
}

// ── Generation progress ───────────────────────────────────────

export interface GenerationProgress {
  step: string
  message: string
  progress: number
}

// ── Upload options ────────────────────────────────────────────

export interface UploadOptions {
  storyboardId?: string
  characterId?: string
  sceneId?: string
  fieldType: string
}

// ── Agent execution (subset exposed to sub-panels) ────────────

export interface AgentExecState {
  isRunning: (agentType: string) => boolean
  logs: Record<string, unknown[]>
  resultTexts: Record<string, string>
  durations: Record<string, number>
  errors: Record<string, string | null>
  lastExecutedAt: Record<string, number>
  /** 清空某个 agent 的日志与错误状态（失败后"清空并返回"用） */
  clearAgent: (agentType: string) => void
}

// ── Panel props ───────────────────────────────────────────────

export interface ScriptPanelProps {
  rawContent: string
  setRawContent: (v: string) => void
  scriptContent: string
  setScriptContent: (v: string) => void
  saving: boolean
  aiLoading: boolean
  isRewriting: boolean
  episode: EpisodeDetail | null
  // Used by the new raw step (novel import + chapter table + event extraction)
  episodeId?: string
  agentExec: AgentExecState
  activeStep: 'raw' | 'rewrite'
  handleSaveRaw: () => Promise<void>
  handleSaveScript: () => Promise<void>
  handleRewrite: () => Promise<void>
  handleSkipRewrite: () => Promise<void>
  // PR-F: Global asset import support
  hasGlobalAssets?: boolean
  globalAssetsImported?: boolean
  importingAssets?: boolean
  onImportGlobalAssets?: () => Promise<void>
  onImportFromScriptWorkbench?: () => Promise<void>
}

export interface ExtractPanelProps {
  characters: Character[]
  scenes: Scene[]
  props: Prop[]
  aiLoading: boolean
  isExtracting: boolean
  episode: EpisodeDetail | null
  agentExec: AgentExecState
  copiedField: string | null
  handleExtract: () => Promise<void>
  handleCopy: (text: string, fieldId: string) => Promise<void>
  onUpdateCharacter?: (id: string, field: string, value: string) => void
  onUpdateScene?: (id: string, field: string, value: string) => void
  onUpdateProp?: (id: string, field: string, value: string) => void
  // PR-F: Global asset import support
  globalAssetsImported?: boolean
  importingAssets?: boolean
  onReimportGlobalAssets?: () => Promise<void>
  // Refresh parent data after AI operations (e.g. asset extraction)
  onRefresh?: () => Promise<void>
}

export interface VoicePanelProps {
  characters: Character[]
  aiLoading: boolean
  agentExec: AgentExecState
  activeStep: 'voice'
  handleVoiceAssign: () => Promise<void>
  handleAssignVoice: (characterId: string, voiceId: string) => Promise<void>
  handleGenerateVoiceSample: (characterId: string, voiceId: string) => Promise<void>
  voiceSamples: Record<string, string>
  generatingSample: string | null
}

export interface StoryboardPanelProps {
  storyboards: Storyboard[]
  aiLoading: boolean
  isStoryboarding: boolean
  episode: EpisodeDetail | null
  agentExec: AgentExecState
  generatingShotImg: string | null
  generatingVideo: string | null
  generatingTts: string | null
  /** 批量配音进行中（可选，由父级传入；配合 handleGenerateAllTts 使用） */
  generatingAllTts?: boolean
  batchProgress: BatchProgress | null
  uploadingField: string | null
  copiedField: string | null
  gridState: GridGenerationState
  activePipelineStep: PipelineStepKey
  handleGenerateStoryboard: () => Promise<void>
  handleEnhanceShotPrompt: (storyboard: Storyboard) => Promise<void>
  handleGenerateAllImages: (onlyIds?: string[]) => Promise<void>
  handleGenerateAllVideos: (onlyIds?: string[]) => Promise<void>
  handleGenerateShotImage: (storyboard: Storyboard) => Promise<void>
  handleGenerateVideo: (storyboard: Storyboard) => Promise<void>
  handleGenerateTts: (storyboard: Storyboard) => Promise<void>
  /** 批量生成全部配音（可选；未传入时工具栏不展示该按钮） */
  handleGenerateAllTts?: (onlyIds?: string[]) => Promise<void>
  handleUpload: (file: File, options: UploadOptions, fieldKey: string) => Promise<void>
  handleCopy: (text: string, fieldId: string) => Promise<void>
  handleUpdateStoryboard: (id: string, data: Partial<Storyboard>) => Promise<void>
  handleGridGenerate: (config: GridConfig) => Promise<void>
  // Refresh parent data after AI operations (e.g. prompt polishing)
  onRefresh?: () => Promise<void>
  // Workspace model selection (used to choose the right prompt polishing mode)
  workspaceModels?: { llm?: string; image?: string; video?: string; tts?: string }
}

export interface CharImagesPanelProps {
  characters: Character[]
  aiLoading: boolean
  generatingCharImg: string | null
  batchProgress: BatchProgress | null
  uploadingField: string | null
  copiedField: string | null
  handleGenerateCharSheet: (charId: string) => Promise<void>
  handleGenerateCharImage: (charId: string) => Promise<void>
  /** 批量生成全部头像（统一批量执行器：并发/取消/失败重试） */
  handleGenerateAllCharImages?: (onlyIds?: string[]) => Promise<void>
  handleUpload: (file: File, options: UploadOptions, fieldKey: string) => Promise<void>
  handleCopy: (text: string, fieldId: string) => Promise<void>
}

export interface SceneImagesPanelProps {
  scenes: Scene[]
  aiLoading: boolean
  generatingSceneImg: string | null
  batchProgress: BatchProgress | null
  uploadingField: string | null
  copiedField: string | null
  handleGenerateSceneImage: (sceneId: string) => Promise<void>
  /** 批量生成全部场景图（统一批量执行器：并发/取消/失败重试） */
  handleGenerateAllSceneImages?: (onlyIds?: string[]) => Promise<void>
  handleUpload: (file: File, options: UploadOptions, fieldKey: string) => Promise<void>
  handleCopy: (text: string, fieldId: string) => Promise<void>
}

export interface DubbingPanelProps {
  storyboards: Storyboard[]
  characters: Character[]
  aiLoading: boolean
  generatingTts: string | null
  generatingAllTts: boolean
  batchProgress: BatchProgress | null
  uploadingField: string | null
  handleGenerateTts: (storyboard: Storyboard) => Promise<void>
  handleGenerateAllTts: (onlyIds?: string[]) => Promise<void>
  handleUpload: (file: File, options: UploadOptions, fieldKey: string) => Promise<void>
}

export interface ShotFramesPanelProps {
  storyboards: Storyboard[]
  characters: Character[]
  scenes: Scene[]
  aiLoading: boolean
  generatingShotImg: string | null
  batchProgress: BatchProgress | null
  uploadingField: string | null
  copiedField: string | null
  handleGenerateShotImage: (storyboard: Storyboard) => Promise<void>
  /** 批量生成全部图片（可选；未传入时工具栏不展示该按钮） */
  handleGenerateAllImages?: () => Promise<void>
  handleUpload: (file: File, options: UploadOptions, fieldKey: string) => Promise<void>
  handleCopy: (text: string, fieldId: string) => Promise<void>
}

export interface VideoPanelProps {
  storyboards: Storyboard[]
  aiLoading: boolean
  generatingVideo: string | null
  batchProgress: BatchProgress | null
  uploadingField: string | null
  copiedField: string | null
  handleGenerateVideo: (storyboard: Storyboard) => Promise<void>
  handleGenerateAllVideos: (onlyIds?: string[]) => Promise<void>
  handleUpload: (file: File, options: UploadOptions, fieldKey: string) => Promise<void>
  handleCopy: (text: string, fieldId: string) => Promise<void>
}

export interface ComposePanelProps {
  storyboards: Storyboard[]
  aiLoading: boolean
  composing: string | null
  composingAll: boolean
  batchProgress: BatchProgress | null
  previewMode: boolean
  currentPreviewShot: number
  exporting: boolean
  previewVideoRef: React.RefObject<HTMLVideoElement | null>
  previewAudioRef: React.RefObject<HTMLAudioElement | null>
  perms: UserPermissions
  /** 服务端 FFmpeg 合并的整集成片 URL（episode.videoUrl），空则未合成 */
  episodeVideoUrl: string | null
  /** 成片时长（秒），0 表示未知 */
  episodeDuration: number
  /** 整集成片合并进行中 */
  merging: boolean
  /** 服务端 FFmpeg 可用 */
  ffmpegAvailable: boolean
  handleComposeShot: (storyboard: Storyboard) => Promise<void>
  handleComposeAll: (onlyIds?: string[]) => Promise<void>
  handleStartPreview: () => void
  handlePreviewEnded: () => void
  handleExport: () => Promise<void>
  handleServerMerge: () => Promise<void>
  setPreviewMode: (v: boolean) => void
  setCurrentPreviewShot: (v: number | ((prev: number) => number)) => void
}

export interface ProductionPanelProps {
  storyboards: Storyboard[]
  characters: Character[]
  scenes: Scene[]
  aiLoading: boolean
  agentExec: AgentExecState
  generatingCharImg: string | null
  generatingSceneImg: string | null
  generatingShotImg: string | null
  generatingVideo: string | null
  generatingTts: string | null
  generatingAllTts: boolean
  composing: string | null
  composingAll: boolean
  batchProgress: BatchProgress | null
  uploadingField: string | null
  copiedField: string | null
  previewMode: boolean
  currentPreviewShot: number
  exporting: boolean
  previewVideoRef: React.RefObject<HTMLVideoElement | null>
  previewAudioRef: React.RefObject<HTMLAudioElement | null>
  perms: UserPermissions
  // Handlers
  handleGenerateCharSheet: (charId: string) => Promise<void>
  handleGenerateCharImage: (charId: string) => Promise<void>
  handleGenerateSceneImage: (sceneId: string) => Promise<void>
  handleGenerateShotImage: (storyboard: Storyboard) => Promise<void>
  handleGenerateAllImages: (onlyIds?: string[]) => Promise<void>
  handleGenerateVideo: (storyboard: Storyboard) => Promise<void>
  handleGenerateAllVideos: (onlyIds?: string[]) => Promise<void>
  handleGenerateTts: (storyboard: Storyboard) => Promise<void>
  handleGenerateAllTts: (onlyIds?: string[]) => Promise<void>
  handleComposeShot: (storyboard: Storyboard) => Promise<void>
  handleComposeAll: (onlyIds?: string[]) => Promise<void>
  handleStartPreview: () => void
  handlePreviewEnded: () => void
  handleExport: () => Promise<void>
  handleUpload: (file: File, options: UploadOptions, fieldKey: string) => Promise<void>
  handleCopy: (text: string, fieldId: string) => Promise<void>
  setPreviewMode: (v: boolean) => void
  setCurrentPreviewShot: (v: number | ((prev: number) => number)) => void
  // Optional navigation back to the storyboard tab (used by the "前往分镜" button)
  setActiveStep?: (step: string) => void
}
