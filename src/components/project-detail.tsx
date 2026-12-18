'use client'

import { ProjectDetailHeader } from './project-detail/project-detail-header'
import { ProjectDetailContent } from './project-detail/project-detail-content'
import { ProjectDetailDialogs } from './project-detail/project-detail-dialogs'
import { ThreeStageProgress } from './project-detail/three-stage-progress'
import { useProjectDetail } from './project-detail/use-project-detail'

export function ProjectDetailView() {
  const state = useProjectDetail()
  const { drama, tc, tp } = state

  return (
    <div className="flex-1 flex flex-col">
      <ProjectDetailHeader state={state} />

      {/* Three-Stage Progress */}
      {drama && (
        <div className="border-b border-border/50 bg-muted/20">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4">
            <ThreeStageProgress drama={drama} tc={tc} tp={tp} />
          </div>
        </div>
      )}

      <ProjectDetailContent state={state} />
      <ProjectDetailDialogs state={state} />
    </div>
  )
}
