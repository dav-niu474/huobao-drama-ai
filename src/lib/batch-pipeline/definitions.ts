export interface BatchState {
  dramaId: string
  status: 'running' | 'completed' | 'paused' | 'failed'
  totalEpisodes: number
  completedEpisodes: number
  currentEpisodeIndex: number
  currentStep: string
  episodes: EpisodeBatchState[]
  startedAt: Date
  error?: string
}

export interface EpisodeBatchState {
  episodeId: string
  episodeNumber: number
  title: string
  status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped'
  completedSteps: number
  totalSteps: number
  currentStep: string | null
  /** 软失败步骤的错误明细（步骤继续执行但错误被记录，供前端展示） */
  stepErrors?: string[]
  error?: string
}

export interface BatchStatusResponse {
  batchId: string
  status: 'running' | 'completed' | 'paused' | 'failed'
  totalEpisodes: number
  completedEpisodes: number
  currentEpisode: number
  currentStep: string
  progressPercent: number
  episodes: EpisodeBatchState[]
}

// ── Pipeline step definitions (aligned with pipeline-status API) ──

export const PIPELINE_STEPS_ORDER = [
  'script:raw',
  'script:rewrite',
  'script:extract',
  'script:voice',
  'script:storyboard',
  'prod:chars',
  'prod:scenes',
  'prod:dubbing',
  'prod:shots',
  'prod:videos',
  'prod:compose',
  'export:merge',
] as const

export type PipelineStep = (typeof PIPELINE_STEPS_ORDER)[number]

// ── Step labels for Chinese display ──

export const STEP_LABELS: Record<PipelineStep, string> = {
  'script:raw': '原始内容',
  'script:rewrite': 'AI改写',
  'script:extract': '角色场景提取',
  'script:voice': '音色分配',
  'script:storyboard': '分镜生成',
  'prod:chars': '角色形象',
  'prod:scenes': '场景图片',
  'prod:dubbing': '配音生成',
  'prod:shots': '镜头图片',
  'prod:videos': '视频生成',
  'prod:compose': '视频合成',
  'export:merge': '拼接导出',
}

