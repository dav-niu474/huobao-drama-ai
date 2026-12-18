import { useEffect, useRef, useState, useCallback } from 'react'
import { motion } from 'framer-motion'
import { useQueryClient } from '@tanstack/react-query'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Film, Users, MapPin, Clock, Trash2, Image as ImageIcon, Video, Clapperboard, Coins } from 'lucide-react'
import type { Drama } from '@/lib/store'
import { computeCardProgress, getStyleLabel, relativeTime } from './shared'
import { projectDetailQueryOptions } from '../project-detail/query'

function FilmStripSprockets() {
  return (
    <div className="flex items-center justify-between px-3 py-1.5 bg-muted/40 rounded-t-lg">
      {Array.from({ length: 5 }).map((_, i) => (
        <div
          key={i}
          className="w-2.5 h-3.5 rounded-[2px] bg-border/60"
        />
      ))}
    </div>
  )
}


export function ProjectCard({
  drama,
  onClick,
  onDelete,
  tc,
  tp,
}: {
  drama: Drama
  onClick: () => void
  onDelete: () => void
  tc: any  // common namespace
  tp: any  // project namespace
}) {
  const [hovered, setHovered] = useState(false)
  const queryClient = useQueryClient()
  const cardRef = useRef<HTMLDivElement>(null)
  const prefetch = useCallback(() => {
    void queryClient.prefetchQuery(projectDetailQueryOptions(drama.id))
  }, [drama.id, queryClient])

  useEffect(() => {
    const node = cardRef.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        prefetch()
        observer.disconnect()
      }
    }, { rootMargin: '240px' })
    observer.observe(node)
    return () => observer.disconnect()
  }, [prefetch])

  const charCount = drama._count?.characters ?? 0
  const sceneCount = drama._count?.scenes ?? 0
  const epCount = drama._count?.episodes ?? 0
  const p = drama.progress
  const { overallPercent, scriptPct } = computeCardProgress(drama)
  const hasProgressData = !!p && (epCount > 0 || p.storyboards > 0)

  return (
    <motion.div
      ref={cardRef}
      whileHover={{ y: -4 }}
      onHoverStart={() => { setHovered(true); prefetch() }}
      onHoverEnd={() => setHovered(false)}
    >
      <Card
        className="cursor-pointer group relative overflow-hidden border-border/60 hover:border-primary/60 hover:shadow-[0_0_16px_oklch(0.72_0.15_75/0.2)] transition-all duration-300 py-0 gap-0"
        onClick={onClick}
      >
        <FilmStripSprockets />
        <CardContent className="p-4 pt-3 flex flex-col gap-3">
          {/* Title */}
          <h3 className="text-base font-semibold leading-snug line-clamp-2 pr-6">
            {drama.title}
          </h3>

          {/* Tags and generation cost */}
          <div className="flex flex-wrap gap-1.5 items-center">
            <Badge variant="secondary" className="text-[11px] px-2 py-0">
              {drama.genre}
            </Badge>
            <Badge variant="outline" className="text-[11px] px-2 py-0">
              {getStyleLabel(drama.style, tp)}
            </Badge>
            {p && p.costCredits > 0 && <Badge variant="outline" className="text-[10px] px-1.5 py-0 gap-0.5 text-amber-600 border-amber-500/30 bg-amber-500/5 ml-auto"><Coins className="size-2.5" />{p.costCredits}</Badge>}
          </div>

          {/* Meta */}
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Users className="size-3" />{charCount}
            </span>
            <span className="flex items-center gap-1">
              <MapPin className="size-3" />{sceneCount}
            </span>
            <span className="flex items-center gap-1">
              <Film className="size-3" />{epCount}{tc('episodes')}
            </span>
          </div>

          {/* Production progress from episode and shot aggregates */}
          {hasProgressData && (
            <div className="space-y-1.5">
              <Progress value={overallPercent} className="h-1.5" />
              <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
                <span className={scriptPct === 100 ? 'text-emerald-600 font-medium' : ''}>{tp('scriptDone', { done: p?.scriptedEpisodes ?? 0, total: epCount })}</span>
                {p && p.storyboards > 0 && <span><ImageIcon className="size-2.5 inline" /> {p.shotsWithImage} <Video className="size-2.5 inline ml-1" /> {p.shotsWithVideo} <Clapperboard className="size-2.5 inline ml-1" /> {p.shotsComposed}</span>}
                <span className="shrink-0">{tp('percentComplete', { percent: overallPercent })}</span>
              </div>
              {p && p.episodesWithVideo > 0 && <p className="text-[10px] text-emerald-600/80">{tp('episodesWithVideo', { count: p.episodesWithVideo })}</p>}
            </div>
          )}

          {/* Time */}
          <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
            <Clock className="size-3" />
            <span>{relativeTime(drama.updatedAt, tc)}</span>
          </div>
        </CardContent>

        {/* Delete button */}
        <Button
          variant="ghost"
          size="icon"
          className={`absolute top-2 right-2 size-7 text-muted-foreground hover:text-destructive transition-opacity ${
            hovered ? 'opacity-100' : 'opacity-0'
          }`}
          onClick={(e) => {
            e.stopPropagation()
            onDelete()
          }}
        >
          <Trash2 className="size-3.5" />
        </Button>
      </Card>
    </motion.div>
  )
}

