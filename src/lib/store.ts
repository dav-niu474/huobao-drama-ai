import { create } from 'zustand'

// ============================================================
// Type Definitions — aligned with Prisma schema
// ============================================================

export interface Drama {
  id: string
  title: string
  description: string
  genre: string
  style: string
  coverImage: string | null
  totalEpisodes: number
  status: string
  defaultLockedConfig: string | null
  styleTemplate: string
  novelSource: string | null
  novelParsed: boolean
  artStyle: string | null
  assetStatus: string
  // 整剧成片 — merged full-drama video
  finalVideoUrl: string | null
  finalVideoDuration: number
  dramaMergedAt: string | null
  createdAt: string
  updatedAt: string
  _count?: { episodes: number; characters: number; scenes: number }
  /** Per-project production aggregates returned by GET /api/dramas. */
  progress?: { scriptedEpisodes: number; episodesWithVideo: number; totalDuration: number; storyboards: number; shotsWithImage: number; shotsWithVideo: number; shotsComposed: number; costCredits: number }
}

export interface Prop {
  id: string
  dramaId: string
  name: string
  category: string
  description: string
  imagePrompt: string | null
  imageUrl: string | null
  // Anchor fields (optional until the prop bible/sheet lands server-side)
  sheetImageUrl?: string | null
  lockedReferenceImage?: string | null
  referenceImageUrl?: string | null
  bible?: string
  bibleVersion?: number
  styleLock?: boolean
  assetId: string | null
  createdAt: string
  updatedAt: string
}

export interface DramaDetail extends Drama {
  episodes: Episode[]
  characters: Character[]
  scenes: Scene[]
  props: Prop[]
}

export interface LockedConfig {
  llm?: string
  image?: string
  video?: string
  tts?: string
}

export interface Episode {
  id: string
  dramaId: string
  episodeNumber: number
  title: string
  rawContent: string | null
  scriptContent: string | null
  scriptStatus: string
  extractStatus: string
  storyboardStatus: string
  status: string
  lockedConfig: string | null
  sourceChapterIds: string   // JSON array of chapter indices
  globalAssetsImported: boolean
  videoUrl: string | null
  duration: number
  createdAt: string
  updatedAt: string
  _count?: { storyboards: number }
}

export interface EpisodeDetail extends Episode {
  storyboards: Storyboard[]
}

export interface Character {
  id: string
  dramaId: string
  name: string
  role: string
  gender: string
  age: string
  appearance: string
  personality: string
  voiceStyle: string
  voiceId: string | null
  imagePrompt: string | null
  imageUrl: string | null
  sheetImageUrl: string | null
  referenceImageUrl?: string | null
  frontImageUrl: string | null
  sideImageUrl: string | null
  backImageUrl: string | null
  assetId: string | null
  // Consistency fields
  styleLock: boolean
  lockedReferenceImage: string | null
  visualFingerprint: string  // JSON string
  bible?: string
  bibleVersion?: number
  episodeIds: string         // JSON array of episode IDs
  createdAt: string
  updatedAt: string
}

export interface Scene {
  id: string
  dramaId: string
  location: string
  timeOfDay: string
  description: string
  prompt: string
  imageUrl: string | null
  assetId: string | null
  // Consistency fields
  styleLock: boolean
  bible?: string
  bibleVersion?: number
  sheetImageUrl?: string | null
  referenceImageUrl?: string | null
  lockedReferenceImage: string | null
  episodeIds: string         // JSON array of episode IDs
  createdAt: string
  updatedAt: string
}

export interface Storyboard {
  id: string
  episodeId: string
  shotNumber: number
  title: string
  shotType: string
  cameraAngle: string
  cameraMovement: string
  action: string
  description: string
  dialogue: string | null
  dialogueChar: string | null
  duration: number
  imagePrompt: string | null
  videoPrompt: string | null
  atmosphere: string | null
  bgmPrompt: string | null
  soundEffect: string | null
  firstFrameUrl: string | null
  lastFrameUrl: string | null
  referenceImages: string | null
  // Per-shot cited assets (optional: legacy rows predate these fields)
  characterIds?: string      // JSON array of character ids
  sceneId?: string | null
  propIds?: string           // JSON array of prop ids
  assetRefs?: string
  videoUrl: string | null
  ttsAudioUrl: string | null
  composedUrl: string | null
  status: string
  createdAt: string
  updatedAt: string
}

// ============================================================
// View type for client-side navigation
// ============================================================

// ============================================================
// Asset Library types
// ============================================================

export interface Asset {
  id: string
  name: string
  category: string // "character" | "scene" | "prop"
  subcategory: string | null
  tags: string // JSON array
  thumbnail: string | null
  userId: string | null
  isPublic: boolean
  usageCount: number
  description: string
  imagePrompt: string | null
  imageUrls: string // JSON array
  data: string // JSON
  createdAt: string
  updatedAt: string
  user?: { id: string; name: string } | null
}

export type AppView = 'projects' | 'project-detail' | 'script-workbench' | 'asset-workbench' | 'episode-workspace' | 'settings' | 'asset-library' | 'marketplace' | 'series' | 'actors' | 'crew'

// ============================================================
// Store interface
// ============================================================

interface WorkspaceModels {
  llm: string
  image: string
  video: string
  tts: string
}

interface AppStore {
  // Navigation
  view: AppView
  selectedDramaId: string | null
  selectedEpisodeId: string | null

  // Navigation actions
  navigateToProjects: () => void
  navigateToProject: (dramaId: string) => void
  navigateToEpisode: (dramaId: string, episodeId: string) => void
  navigateToSettings: () => void
  navigateToAssetLibrary: () => void
  navigateToActors: () => void
  navigateToCrew: () => void
  navigateToScriptWorkbench: (dramaId: string) => void
  navigateToAssetWorkbench: (dramaId: string) => void
  navigateToMarketplace: () => void
  navigateToSeries: () => void

  // Drama data cache
  dramas: Drama[]
  setDramas: (dramas: Drama[]) => void
  currentDrama: DramaDetail | null
  setCurrentDrama: (drama: DramaDetail | null) => void
  currentEpisode: EpisodeDetail | null
  setCurrentEpisode: (episode: EpisodeDetail | null) => void

  // Workspace model selection (persisted to localStorage)
  workspaceModels: WorkspaceModels
  setWorkspaceModel: (category: keyof WorkspaceModels, model: string) => void
  initWorkspaceModels: (models: Partial<WorkspaceModels>) => void
  hydrateWorkspaceModels: () => void

  // Episode-level locked config
  episodeLockedConfig: LockedConfig | null
  setEpisodeLockedConfig: (config: LockedConfig | null) => void
  isConfigLocked: () => boolean

  // Loading states
  loading: boolean
  setLoading: (loading: boolean) => void
  aiLoading: boolean
  setAiLoading: (loading: boolean) => void
}

// ============================================================
// Zustand store
// ============================================================

// Load persisted workspace models from localStorage
function loadWorkspaceModels(): WorkspaceModels {
  if (typeof window === 'undefined') return { llm: '', image: '', video: '', tts: '' }
  try {
    const saved = localStorage.getItem('workspaceModels')
    if (saved) return JSON.parse(saved) as WorkspaceModels
  } catch {}
  return { llm: '', image: '', video: '', tts: '' }
}

export const useAppStore = create<AppStore>((set) => ({
  // Navigation state
  view: 'projects',
  selectedDramaId: null,
  selectedEpisodeId: null,

  // Navigation actions
  navigateToProjects: () =>
    set({
      view: 'projects',
      selectedDramaId: null,
      selectedEpisodeId: null,
      currentDrama: null,
      currentEpisode: null,
      episodeLockedConfig: null,
    }),

  navigateToProject: (dramaId: string) =>
    set({
      view: 'project-detail',
      selectedDramaId: dramaId,
      selectedEpisodeId: null,
      currentEpisode: null,
      episodeLockedConfig: null,
    }),

  navigateToEpisode: (dramaId: string, episodeId: string) =>
    set({
      view: 'episode-workspace',
      selectedDramaId: dramaId,
      selectedEpisodeId: episodeId,
    }),

  navigateToSettings: () =>
    set({
      view: 'settings',
      selectedDramaId: null,
      selectedEpisodeId: null,
      episodeLockedConfig: null,
    }),

  navigateToAssetLibrary: () =>
    set({
      view: 'asset-library',
      selectedEpisodeId: null,
      episodeLockedConfig: null,
    }),

  navigateToActors: () =>
    set({ view: 'actors', selectedEpisodeId: null, episodeLockedConfig: null }),

  navigateToCrew: () =>
    set({ view: 'crew', selectedEpisodeId: null, episodeLockedConfig: null }),

  navigateToScriptWorkbench: (dramaId: string) =>
    set({
      view: 'script-workbench',
      selectedDramaId: dramaId,
      selectedEpisodeId: null,
      episodeLockedConfig: null,
    }),

  navigateToAssetWorkbench: (dramaId: string) =>
    set({
      view: 'asset-workbench',
      selectedDramaId: dramaId,
      selectedEpisodeId: null,
      episodeLockedConfig: null,
    }),

  navigateToMarketplace: () =>
    set({
      view: 'marketplace',
      selectedDramaId: null,
      selectedEpisodeId: null,
      episodeLockedConfig: null,
    }),

  navigateToSeries: () =>
    set({
      view: 'series',
      selectedDramaId: null,
      selectedEpisodeId: null,
      episodeLockedConfig: null,
    }),

  // Drama data cache
  dramas: [],
  setDramas: (dramas: Drama[]) => set({ dramas }),
  currentDrama: null,
  setCurrentDrama: (drama: DramaDetail | null) => set({ currentDrama: drama }),
  currentEpisode: null,
  setCurrentEpisode: (episode: EpisodeDetail | null) =>
    set({ currentEpisode: episode }),

  // Workspace model selection (persisted to localStorage)
  // Use server-safe default to avoid hydration mismatch; hydrated via hydrateWorkspaceModels()
  workspaceModels: { llm: '', image: '', video: '', tts: '' },
  setWorkspaceModel: (category, model) =>
    set((state) => {
      const updated = { ...state.workspaceModels, [category]: model }
      try { localStorage.setItem('workspaceModels', JSON.stringify(updated)) } catch {}
      return { workspaceModels: updated }
    }),
  initWorkspaceModels: (models) =>
    set((state) => {
      // Only fill in empty fields — don't overwrite user selections
      const updated = { ...state.workspaceModels }
      for (const [k, v] of Object.entries(models)) {
        const key = k as keyof WorkspaceModels
        if (!updated[key] && v) updated[key] = v
      }
      try { localStorage.setItem('workspaceModels', JSON.stringify(updated)) } catch {}
      return { workspaceModels: updated }
    }),
  hydrateWorkspaceModels: () => {
    const hydrated = loadWorkspaceModels()
    set({ workspaceModels: hydrated })
  },

  // Episode-level locked config
  episodeLockedConfig: null,
  setEpisodeLockedConfig: (config: LockedConfig | null) => set({ episodeLockedConfig: config }),
  isConfigLocked: () => {
    const state = useAppStore.getState()
    return state.episodeLockedConfig !== null
  },

  // Loading states
  loading: false,
  setLoading: (loading: boolean) => set({ loading }),
  aiLoading: false,
  setAiLoading: (aiLoading: boolean) => set({ aiLoading }),
}))
