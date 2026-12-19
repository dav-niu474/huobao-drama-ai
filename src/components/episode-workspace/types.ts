export interface FailedBatchItem {
  id: string
  label: string
  error: string
}

export type BatchKind = 'images' | 'videos' | 'tts' | 'compose' | 'charImages' | 'sceneImages'
export type PendingNav = { type: 'episode'; id: string } | { type: 'project' } | { type: 'split' }
export type MainTab = 'script' | 'settings' | 'storyboard' | 'studio' | 'film'
export type SettingsTab = 'extract' | 'chars' | 'scenes' | 'props' | 'voice'
export type FilmTab = 'dubbing' | 'shots' | 'videos' | 'compose' | 'timeline' | 'export'

