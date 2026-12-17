import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import type { Character, Scene, Storyboard } from '@/lib/store'

type ViewMode = 'grid' | 'strip'

export function useStoryboardSeko(dramaId: string | null, storyboards: Storyboard[]) {
  const [viewMode, setViewMode] = useState<ViewMode>('grid')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [characters, setCharacters] = useState<Character[]>([])
  const [scenes, setScenes] = useState<Scene[]>([])

  // Best-effort fetch of drama assets for the reference-image association
  useEffect(() => {
    if (!dramaId) return
    let cancelled = false
    Promise.all([api.characters.list(dramaId), api.scenes.list(dramaId)])
      .then(([c, s]) => {
        if (!cancelled) {
          setCharacters(c)
          setScenes(s)
        }
      })
      .catch(() => {
        /* reference association is best-effort — ignore fetch errors */
      })
    return () => {
      cancelled = true
    }
  }, [dramaId])

  const selectedSb = storyboards.find((s) => s.id === selectedId) ?? null

  return { viewMode, setViewMode, selectedId, setSelectedId, characters, scenes, selectedSb }
}
