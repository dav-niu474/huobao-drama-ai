export interface SeriesDrama {
  id: string
  title: string
  coverImage: string | null
  genre: string
  status: string
  totalEpisodes: number
  _count?: { episodes: number; characters: number; scenes: number }
}

export interface SeriesMember {
  id: string
  seriesId: string
  dramaId: string
  order: number
  role: string
  drama: SeriesDrama
}

export interface SeriesData {
  id: string
  title: string
  description: string
  coverImage: string | null
  worldBuildingDoc: string
  userId: string
  createdAt: string
  updatedAt: string
  members: SeriesMember[]
}

export interface ConsistencyResult {
  seriesId: string
  seriesTitle: string
  dramaCount: number
  worldBuildingDoc: string
  issues: Array<{ type: string; description: string; dramas: string[] }>
  passed: boolean
}

export const ROLE_OPTIONS = [
  { value: 'main', labelKey: 'roleMain' },
  { value: 'spinoff', labelKey: 'roleSpinoff' },
  { value: 'prequel', labelKey: 'rolePrequel' },
  { value: 'sequel', labelKey: 'roleSequel' },
]
