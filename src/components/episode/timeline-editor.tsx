'use client'

import { TooltipProvider } from '@/components/ui/tooltip'
import { Film } from 'lucide-react'
import type { Storyboard } from '@/lib/store'
import { useTimelineEditor } from './timeline-editor/use-timeline-editor'
import { TimelineToolbar } from './timeline-editor/timeline-toolbar'
import { TimelineTracks } from './timeline-editor/timeline-tracks'
import { TimelineStatusBar } from './timeline-editor/timeline-status-bar'

export interface TimelineEditorProps {
  storyboards: Storyboard[]
  episodeId: string
  dramaId: string
  onSelectStoryboard?: (storyboard: Storyboard) => void
  onUpdateStoryboard?: (id: string, data: Partial<Storyboard>) => Promise<void>
  onReorderStoryboards?: (orderedIds: string[]) => Promise<void>
}

export function TimelineEditor({
  storyboards,
  episodeId,
  dramaId,
  onSelectStoryboard,
  onUpdateStoryboard,
  onReorderStoryboards,
}: TimelineEditorProps) {
  const editor = useTimelineEditor(storyboards, episodeId, onUpdateStoryboard, onReorderStoryboards)
  const { store, playbackState, currentTime, duration, zoom, snapToGrid, selectedClipId, totalDuration, totalWidth,
    tracksRef, clipPositions, dragIndex, dragOverIndex, editingSubtitleId, editingSubtitleText, setEditingSubtitleText,
    setEditingSubtitleId, toast,
    handleRulerClick, handleWheel, handleDragStart, handleDragOver, handleDragLeave, handleDrop, handleDragEnd,
    handleResizeStart, handleSubtitleDoubleClick, handleSubtitleSave, handleExportConfig,
    getSubtitleForStoryboard, getAudioForStoryboard } = editor

  if (!storyboards || storyboards.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center text-muted-foreground p-8">
        <div className="text-center space-y-3">
          <Film className="size-12 mx-auto opacity-30" />
          <p className="text-sm">暂无分镜数据</p>
          <p className="text-xs text-muted-foreground/60">请先生成分镜后再使用时间线编辑器</p>
        </div>
      </div>
    )
  }

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex flex-col h-full bg-zinc-950 text-zinc-100 select-none overflow-hidden">
        <TimelineToolbar
          playbackState={playbackState}
          currentTime={currentTime}
          duration={duration}
          zoom={zoom}
          snapToGrid={snapToGrid}
          totalClips={storyboards.length}
          onPlay={store.play}
          onPause={store.pause}
          onStop={store.stop}
          onSetTime={store.setCurrentTime}
          onSetZoom={store.setZoom}
          onSetSnapToGrid={store.setSnapToGrid}
          onExport={handleExportConfig}
        />

        <TimelineTracks
          storyboards={storyboards}
          store={store}
          tracksRef={tracksRef}
          totalDuration={totalDuration}
          totalWidth={totalWidth}
          zoom={zoom}
          currentTime={currentTime}
          duration={duration}
          selectedClipId={selectedClipId}
          dragIndex={dragIndex}
          dragOverIndex={dragOverIndex}
          editingSubtitleId={editingSubtitleId}
          editingSubtitleText={editingSubtitleText}
          setEditingSubtitleId={setEditingSubtitleId}
          clipPositions={clipPositions}
          setEditingSubtitleText={setEditingSubtitleText}
          toast={toast}
          handleRulerClick={handleRulerClick}
          handleWheel={handleWheel}
          handleDragStart={handleDragStart}
          handleDragOver={handleDragOver}
          handleDragLeave={handleDragLeave}
          handleDrop={handleDrop}
          handleDragEnd={handleDragEnd}
          handleResizeStart={handleResizeStart}
          handleSubtitleDoubleClick={handleSubtitleDoubleClick}
          handleSubtitleSave={handleSubtitleSave}
          getSubtitleForStoryboard={getSubtitleForStoryboard}
          getAudioForStoryboard={getAudioForStoryboard}
          onSelectStoryboard={onSelectStoryboard}
          onUpdateStoryboard={onUpdateStoryboard}
        />

        <TimelineStatusBar
          currentTime={currentTime}
          duration={duration}
          zoom={zoom}
          totalClips={storyboards.length}
          totalTransitions={store.transitions.length}
          onSetZoom={store.setZoom}
        />
      </div>
    </TooltipProvider>
  )
}
