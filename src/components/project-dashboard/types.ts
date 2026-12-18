export interface DashboardData {
  drama: {
    id: string
    title: string
    genre: string
    style: string
    artStyle: string | null
    totalEpisodes: number
    status: string
    createdAt: string
  }
  episodes: Array<{
    id: string
    episodeNumber: number
    title: string
    status: string
    pipelineProgress: number
    currentStep: string | null
    completedSteps: number
    totalSteps: number
    hasVideo: boolean
  }>
  assets: {
    totalCharacters: number
    charactersWithImages: number
    totalScenes: number
    scenesWithImages: number
    totalProps: number
    propsWithImages: number
    totalStoryboards: number
    storyboardsWithFrames: number
    storyboardsWithVideos: number
    storyboardsWithTts: number
    storyboardsComposed: number
  }
  costs: {
    totalCredits: number
    byCategory: { image: number; video: number; tts: number; llm: number }
  }
  team: {
    totalMembers: number
    ownerName: string
    roles: { owner: number; editor: number; viewer: number }
  }
  recentActivity: Array<{
    type: 'comment' | 'image' | 'video' | 'tts'
    description: string
    userName: string
    createdAt: string
  }>
}

