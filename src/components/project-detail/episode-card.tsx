import { motion } from 'framer-motion'
import { Card, CardContent } from '@/components/ui/card'
import { Clock, Clapperboard, ChevronRight, Film, Lock } from 'lucide-react'
import { type Episode } from '@/lib/store'
import { formatDuration, isLocked, scriptStatusLabel } from './helpers'

export function EpisodeCard({
  episode,
  onClick,
  tc,
  tp,
}: {
  episode: Episode
  onClick: () => void
  tc: (key: string, opts?: Record<string, number>) => string
  tp: (key: string, opts?: Record<string, number>) => string
}) {
  const status = scriptStatusLabel(episode.scriptStatus, tp)
  const storyboardCount = episode._count?.storyboards ?? 0
  const durationStr = formatDuration(episode.duration)
  const locked = isLocked(episode.lockedConfig)

  return (
    <motion.div whileHover={{ x: 4 }}>
      <Card
        className="cursor-pointer group border-border/50 hover:border-primary/50 hover:shadow-[0_0_12px_oklch(0.72_0.15_75/0.15)] transition-all duration-200 py-0 gap-0"
        onClick={onClick}
      >
        <CardContent className="p-4 flex items-center gap-4">
          {/* Episode number badge */}
          <div className="flex-shrink-0 w-11 h-11 rounded-lg bg-primary/10 flex items-center justify-center">
            <span className="text-sm font-bold text-primary">
              E{String(episode.episodeNumber).padStart(2, '0')}
            </span>
          </div>

          {/* Info */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <h4 className="text-sm font-medium truncate">
                {episode.title || tp('episode', { number: episode.episodeNumber })}
              </h4>
              {/* Lock icon */}
              {locked && (
                <Lock className="size-3 text-amber-500 flex-shrink-0" />
              )}
              {/* Status dot */}
              <div className="flex items-center gap-1.5">
                <span className={`size-2 rounded-full ${status.color}`} />
                <span className="text-[11px] text-muted-foreground">{status.label}</span>
              </div>
            </div>
            <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
              {storyboardCount > 0 && (
                <span className="flex items-center gap-1">
                  <Film className="size-3" />
                  {storyboardCount}{tc('shots')}
                </span>
              )}
              {durationStr && (
                <span className="flex items-center gap-1">
                  <Clock className="size-3" />
                  {durationStr}
                </span>
              )}
              {episode.videoUrl && (
                <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-300 font-medium">
                  <Clapperboard className="size-3" />
                  已出片
                </span>
              )}
            </div>
          </div>

          {/* Arrow */}
          <ChevronRight className="size-4 text-muted-foreground/40 group-hover:text-primary transition-colors flex-shrink-0" />
        </CardContent>
      </Card>
    </motion.div>
  )
}
