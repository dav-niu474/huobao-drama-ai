'use client'

import { motion } from 'framer-motion'
import { Loader2 } from 'lucide-react'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Progress } from '@/components/ui/progress'
import { panelVariants } from './helpers'
import { BatchProgressControls } from './batch-progress-controls'
import type { ComposePanelProps } from './types'
import { ComposeEmptyState } from './compose-panel/empty-state'
import { ComposePipelineStatus } from './compose-panel/pipeline-status'
import { EpisodeMergeSection } from './compose-panel/episode-merge-section'
import { ComposeToolbar } from './compose-panel/toolbar-actions'
import { ComposeTimeline } from './compose-panel/timeline'
import { SequencePreview } from './compose-panel/sequence-preview'
import { useComposePanel } from './compose-panel/use-compose-panel'

export function ComposePanel({
  storyboards, aiLoading, composing, composingAll, batchProgress, previewMode, currentPreviewShot,
  exporting, previewVideoRef, previewAudioRef, perms, episodeVideoUrl, episodeDuration, merging,
  ffmpegAvailable, handleComposeShot, handleComposeAll, handleStartPreview, handlePreviewEnded,
  handleExport, handleServerMerge, setPreviewMode, setCurrentPreviewShot,
}: ComposePanelProps) {
  const stats = useComposePanel(storyboards)
  const currentPreviewStoryboard = previewMode ? stats.videoShots[currentPreviewShot] : undefined

  if (storyboards.length === 0) return <ComposeEmptyState />

  return <motion.div variants={panelVariants} initial="initial" animate="animate" exit="exit" className="flex flex-col h-full">
    <div className="flex items-center justify-between px-4 py-2 border-b border-border/50 flex-wrap gap-2">
      <div className="flex items-center gap-3"><span className="text-xs font-mono text-primary/80">11</span><div><h2 className="text-sm font-semibold">视频合成</h2><p className="text-[10px] text-muted-foreground">合成视频+配音+字幕 · 预览 · 导出成片</p></div></div>
      <div className="flex min-w-0 items-center gap-2 flex-wrap">{batchProgress && <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground"><Loader2 className="size-3 animate-spin" /><span>{batchProgress.message}</span><Progress value={(batchProgress.current / batchProgress.total) * 100} className="h-1.5 w-20" /><BatchProgressControls progress={batchProgress} /></div>}</div>
    </div>
    <ScrollArea className="flex-1 min-w-0"><div className="min-w-0 p-4 space-y-4">
      <ComposePipelineStatus {...stats} />
      <EpisodeMergeSection aiLoading={aiLoading} composing={composing} perms={perms} episodeVideoUrl={episodeVideoUrl} episodeDuration={episodeDuration} merging={merging} ffmpegAvailable={ffmpegAvailable} handleServerMerge={handleServerMerge} shotsWithVideo={stats.shotsWithVideo} browserVideoShots={stats.browserVideoShots} browser={stats} />
      <ComposeToolbar ffmpegAvailable={ffmpegAvailable} episodeVideoUrl={episodeVideoUrl} shotsWithVideo={stats.shotsWithVideo} shotsComposed={stats.shotsComposed} composingAll={composingAll} composing={composing} aiLoading={aiLoading} videoShots={stats.videoShots} exporting={exporting} perms={perms} handleComposeAll={handleComposeAll} handleStartPreview={handleStartPreview} handleExport={handleExport} />
      <ComposeTimeline storyboards={storyboards} composing={composing} handleComposeShot={handleComposeShot} />
      <SequencePreview previewMode={previewMode} currentPreviewShot={currentPreviewShot} videoShots={stats.videoShots} currentPreviewStoryboard={currentPreviewStoryboard} previewVideoRef={previewVideoRef} previewAudioRef={previewAudioRef} handlePreviewEnded={handlePreviewEnded} setPreviewMode={setPreviewMode} setCurrentPreviewShot={setCurrentPreviewShot} />
    </div></ScrollArea>
  </motion.div>
}
