'use client'

import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { ProjectDashboardView } from './project-dashboard/dashboard-view'
import { useProjectDashboardData } from './project-dashboard/use-project-dashboard-data'

export function ProjectDashboard({ dramaId, onBack }: { dramaId: string; onBack: () => void }) {
  const tc = useTranslations('common')
  const tp = useTranslations('projectDetail')
  const tproj = useTranslations('project')
  const { data, loading, error } = useProjectDashboardData(dramaId)
  const styleLabels: Record<string, string> = { realistic: tproj('styleRealistic'), anime: tproj('styleAnime'), cinematic: tproj('styleCinematic'), comic: tproj('styleComic'), watercolor: tproj('styleWatercolor'), '3d': tproj('style3d') }

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="size-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">{tp('loadingDashboard')}</p>
        </div>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <p className="text-sm text-destructive">{tp('loadDetailFailed')}: {error}</p>
          <Button variant="outline" size="sm" onClick={onBack}>
            <ArrowLeft className="size-4" /> {tc('back')}
          </Button>
        </div>
      </div>
    )
  }

  return <ProjectDashboardView data={data!} onBack={onBack} tc={tc} tp={tp} styleLabels={styleLabels} />
}
