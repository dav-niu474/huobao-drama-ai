import { useAppStore, type DramaDetail } from '@/lib/store'
import { ArrowRight } from 'lucide-react'

type StageStatus = 'completed' | 'in-progress' | 'pending'

interface StageInfo {
  key: 'script' | 'assets' | 'production'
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
      label: tp('scriptGeneration'),
      status: scriptStage,
      stats: totalEpisodes > 0
        ? tp('episodesGenerated', { completed: episodesWithScript, total: totalEpisodes })
        : tp('notStarted'),
      onClick: () => navigateToScriptWorkbench(drama.id),
    },
    {
      key: 'assets',
      label: tp('assetManagement'),
      status: assetStage,
      stats: hasAssets
        ? tp('charSceneProp', { chars: charCount, scenes: sceneCount, props: propCount })
        : tp('notExtracted'),
      onClick: () => navigateToAssetWorkbench(drama.id),
    },
    {
      key: 'production',
      label: tp('pipelineProduction'),
      status: productionStage,
      stats: totalEpisodes > 0
        ? tp('episodesCompleted', { completed: completedEpisodes, total: totalEpisodes })
        : tp('notStarted'),
      onClick: handleNavigateToProduction,
    },
  ]

  return (
    <nav aria-label="项目制作进度" className="flex min-w-0 items-center gap-1 overflow-hidden text-xs">
      {stages.map((stage, idx) => {
        return (
          <div key={stage.key} className="flex min-w-0 flex-1 items-center gap-1">
            <button
              onClick={stage.onClick}
              className="flex min-w-0 items-center gap-1.5 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className={`shrink-0 font-medium ${stage.status === 'pending' ? 'text-muted-foreground' : 'text-foreground'}`}>{stage.key === 'script' ? '剧本' : stage.key === 'assets' ? '素材' : '生产'}</span>
              <span className="truncate text-muted-foreground">{stage.stats}</span>
            </button>
            {idx < stages.length - 1 && (
              <ArrowRight className="size-3 shrink-0 text-muted-foreground/50" />
            )}
          </div>
        )
      })}
    </nav>
  )
}
