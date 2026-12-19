import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import type { Character, Prop, Scene, Storyboard } from '@/lib/store'

type ViewMode = 'grid' | 'strip'

export function useStoryboardSeko(dramaId: string | null, storyboards: Storyboard[]) {
  const [viewMode, setViewMode] = useState<ViewMode>('grid')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [characters, setCharacters] = useState<Character[]>([])
  const [scenes, setScenes] = useState<Scene[]>([])
  const [props, setProps] = useState<Prop[]>([])

  // Best-effort fetch of drama assets for the reference-image association
  useEffect(() => {
    if (!dramaId) return
    let cancelled = false
    Promise.allSettled([api.characters.list(dramaId), api.scenes.list(dramaId), api.props.list(dramaId)])
      .then(([c, s, pr]) => {
        if (cancelled) return
        if (c.status === 'fulfilled') setCharacters(c.value)
        if (s.status === 'fulfilled') setScenes(s.value)
        if (pr.status === 'fulfilled') setProps(pr.value)
      })
      .catch(() => {
        /* reference association is best-effort — ignore fetch errors */
      })
    return () => {
      cancelled = true
    }
  }, [dramaId])

  const selectedSb = storyboards.find((s) => s.id === selectedId) ?? null

  return { viewMode, setViewMode, selectedId, setSelectedId, characters, scenes, props, selectedSb }
}
