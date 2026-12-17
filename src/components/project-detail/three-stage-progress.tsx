import { useAppStore, type DramaDetail } from '@/lib/store'
import { Badge } from '@/components/ui/badge'
import { ArrowRight, BookOpen, ChevronRight, Film, Palette } from 'lucide-react'

type StageStatus = 'completed' | 'in-progress' | 'pending'

interface StageInfo {
  key: 'script' | 'assets' | 'production'
  icon: typeof BookOpen
  label: string
  status: StageStatus
  stats: string
  onClick: () => void
}

export function ThreeStageProgress({ drama, tc, tp }: { drama: DramaDetail; tc: (key: string, opts?: Record<string, number>) => string; tp: (key: string, opts?: Record<string, number>) => string }) {
  const navigateToScriptWorkbench = useAppStore((s) => s.navigateToScriptWorkbench)
  const navigateToAssetWorkbench = useAppStore((s) => s.navigateToAssetWorkbench)
  const navigateToEpisode = useAppStore((s) => s.navigateToEpisode)

  // Determine script stage status
  const episodesWithScript = drama.episodes?.filter((ep) => ep.scriptContent).length ?? 0
  const totalEpisodes = drama.episodes?.length ?? 0
  const scriptStage: StageStatus =
    totalEpisodes > 0 && episodesWithScript === totalEpisodes
      ? 'completed'
      : episodesWithScript > 0 || drama.novelParsed
      ? 'in-progress'
      : 'pending'

  // Determine asset stage status
  const charCount = drama.characters?.length ?? 0
  const sceneCount = drama.scenes?.length ?? 0
  const propCount = drama.props?.length ?? 0
  const hasAssets = charCount > 0 || sceneCount > 0 || propCount > 0
  const assetStage: StageStatus =
    drama.assetStatus === 'ready'
      ? 'completed'
      : drama.assetStatus === 'partial' || drama.assetStatus === 'extracting' || hasAssets
      ? 'in-progress'
      : 'pending'

  // Determine production stage status
  const completedEpisodes = drama.episodes?.filter(
    (ep) => ep.status === 'completed' || (ep.videoUrl && ep.duration > 0)
  ).length ?? 0
  const productionStage: StageStatus =
    totalEpisodes > 0 && completedEpisodes === totalEpisodes
      ? 'completed'
      : completedEpisodes > 0
      ? 'in-progress'
      : 'pending'

  // Navigate to first uncompleted episode
  const handleNavigateToProduction = () => {
    const uncompleted = drama.episodes?.find(
      (ep) => ep.status !== 'completed'
    )
    if (uncompleted) {
      navigateToEpisode(drama.id, uncompleted.id)
    } else if (drama.episodes && drama.episodes.length > 0) {
      navigateToEpisode(drama.id, drama.episodes[0].id)
    }
  }

  const stages: StageInfo[] = [
    {
      key: 'script',
      icon: BookOpen,
      label: tp('scriptGeneration'),
      status: scriptStage,
      stats: totalEpisodes > 0
        ? tp('episodesGenerated', { completed: episodesWithScript, total: totalEpisodes })
        : tp('notStarted'),
      onClick: () => navigateToScriptWorkbench(drama.id),
    },
    {
      key: 'assets',
      icon: Palette,
      label: tp('assetManagement'),
      status: assetStage,
      stats: hasAssets
        ? tp('charSceneProp', { chars: charCount, scenes: sceneCount, props: propCount })
        : tp('notExtracted'),
      onClick: () => navigateToAssetWorkbench(drama.id),
    },
    {
      key: 'production',
      icon: Film,
      label: tp('pipelineProduction'),
      status: productionStage,
      stats: totalEpisodes > 0
        ? tp('episodesCompleted', { completed: completedEpisodes, total: totalEpisodes })
        : tp('notStarted'),
      onClick: handleNavigateToProduction,
    },
  ]

  const statusColors: Record<StageStatus, { bg: string; text: string; border: string; dot: string; glow: string }> = {
    completed: { bg: 'bg-emerald-500/10', text: 'text-emerald-400', border: 'border-emerald-500/30', dot: 'bg-emerald-500', glow: '' },
    'in-progress': { bg: 'bg-amber-500/10', text: 'text-amber-400', border: 'border-amber-500/30', dot: 'bg-amber-500', glow: 'shadow-[0_0_20px_rgba(245,158,11,0.15)]' },
    pending: { bg: 'bg-muted/30', text: 'text-muted-foreground', border: 'border-border/50', dot: 'bg-zinc-500', glow: '' },
  }

  const statusLabels: Record<StageStatus, string> = {
    completed: tc('completed'),
    'in-progress': tc('inProgress'),
    pending: tc('pending'),
  }

  return (
    <div className="flex items-center gap-3 sm:gap-0">
      {stages.map((stage, idx) => {
        const colors = statusColors[stage.status]
        const Icon = stage.icon
        return (
          <div key={stage.key} className="flex items-center gap-3 sm:gap-0 flex-1">
            {/* Stage Card */}
            <button
              onClick={stage.onClick}
              className={`
                group relative flex-1 rounded-xl border p-3 sm:p-4 text-left transition-all duration-200
                hover:border-primary/40 hover:shadow-md cursor-pointer
                ${colors.bg} ${colors.border} ${colors.glow}
              `}
            >
              {/* Active stage amber gradient overlay */}
              {stage.status === 'in-progress' && (
                <div className="absolute inset-0 rounded-xl bg-gradient-to-br from-amber-500/5 to-amber-500/10 pointer-events-none" />
              )}
              <div className="relative flex items-start gap-2 sm:gap-3">
                <div className={`shrink-0 size-8 sm:size-9 rounded-lg flex items-center justify-center ${
                  stage.status === 'in-progress' ? 'bg-amber-500/20' :
                  stage.status === 'completed' ? 'bg-emerald-500/20' : 'bg-muted/60'
                }`}>
                  <Icon className={`size-4 sm:size-4.5 ${
                    stage.status === 'in-progress' ? 'text-amber-500' :
                    stage.status === 'completed' ? 'text-emerald-500' : 'text-muted-foreground'
                  }`} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <span className="text-xs sm:text-sm font-medium truncate">{stage.label}</span>
                    <Badge
                      variant="outline"
                      className={`text-[9px] sm:text-[10px] px-1.5 py-0 h-4 shrink-0 ${colors.text} ${colors.border}`}
                    >
                      <span className={`size-1.5 rounded-full ${colors.dot} mr-1`} />
                      {statusLabels[stage.status]}
                    </Badge>
                  </div>
                  <p className="text-[10px] sm:text-xs text-muted-foreground truncate">{stage.stats}</p>
                </div>
                <ChevronRight className="size-3.5 text-muted-foreground/40 group-hover:text-primary transition-colors shrink-0 mt-1" />
              </div>

              {/* Film strip decoration for active stage */}
              {stage.status === 'in-progress' && (
                <div className="absolute bottom-0 left-2 right-2 h-1 rounded-b-xl bg-gradient-to-r from-amber-500/20 via-amber-500/40 to-amber-500/20"
                  style={{
                    backgroundImage: 'repeating-linear-gradient(90deg, transparent, transparent 6px, rgba(245,158,11,0.15) 6px, rgba(245,158,11,0.15) 8px)',
                  }}
                />
              )}
            </button>

            {/* Arrow connector */}
            {idx < stages.length - 1 && (
              <div className="hidden sm:flex items-center px-1.5">
                <ArrowRight className="size-4 text-muted-foreground/40" />
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
