import type React from 'react'
import { motion } from 'framer-motion'
import type { Storyboard } from '@/lib/store'
import type { TimelineState } from '../timeline-store'
import type { TransitionType } from '../timeline-store'
import { shotTypeLabel } from '../helpers'
import { Slider } from '@/components/ui/slider'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from '@/components/ui/context-menu'
import { Film, Music, Subtitles, ArrowRightLeft, Trash2, Volume2, VolumeX } from 'lucide-react'
import {
  TRACK_HEIGHTS, STATUS_COLORS, STATUS_BORDER_COLORS, TRANSITION_LABELS, TRANSITION_ICONS,
  getStoryboardStatus, formatTime,
} from './constants'

type TimelineStore = TimelineState
type AudioClip = TimelineStore['audioClips'][number]
type Subtitle = TimelineStore['subtitles'][number]
type ClipPosition = { start: number; width: number; end: number }

export interface TimelineTracksProps {
  storyboards: Storyboard[]
  store: TimelineStore
  tracksRef: React.RefObject<HTMLDivElement | null>
  totalDuration: number
  totalWidth: number
  zoom: number
  currentTime: number
  duration: number
  selectedClipId: string | null
  dragIndex: number | null
  dragOverIndex: number | null
  editingSubtitleId: string | null
  editingSubtitleText: string
  setEditingSubtitleId: (value: string | null) => void
  clipPositions: ClipPosition[]
  setEditingSubtitleText: (value: string) => void
  toast: (options: { title?: string; description?: string; variant?: 'default' | 'destructive' }) => void
  handleRulerClick: (e: React.MouseEvent) => void
  handleWheel: (e: React.WheelEvent) => void
  handleDragStart: (e: React.DragEvent, index: number) => void
  handleDragOver: (e: React.DragEvent, index: number) => void
  handleDragLeave: () => void
  handleDrop: (e: React.DragEvent, toIndex: number) => Promise<void>
  handleDragEnd: () => void
  handleResizeStart: (e: React.MouseEvent, index: number, side: 'left' | 'right') => void
  handleSubtitleDoubleClick: (subtitleId: string, text: string) => void
  handleSubtitleSave: (subtitleId: string, storyboardId: string) => void
  getSubtitleForStoryboard: (storyboardId: string) => Subtitle | undefined
  getAudioForStoryboard: (storyboardId: string) => AudioClip | undefined
  onSelectStoryboard?: (storyboard: Storyboard) => void
  onUpdateStoryboard?: (id: string, data: Partial<Storyboard>) => Promise<void>
}

export function TimelineTracks({
  storyboards, store, tracksRef, totalDuration, totalWidth, zoom, currentTime, duration, selectedClipId,
  dragIndex, dragOverIndex, editingSubtitleId, editingSubtitleText, setEditingSubtitleId, clipPositions, setEditingSubtitleText, toast,
  handleRulerClick, handleWheel, handleDragStart, handleDragOver, handleDragLeave, handleDrop, handleDragEnd,
  handleResizeStart, handleSubtitleDoubleClick, handleSubtitleSave, getSubtitleForStoryboard, getAudioForStoryboard,
  onSelectStoryboard, onUpdateStoryboard,
}: TimelineTracksProps) {
  return (
      <div className="flex-1 flex flex-col overflow-hidden" onWheel={handleWheel}>
        {/* Track labels + tracks */}
        <div className="flex-1 flex overflow-hidden">
          {/* Track labels */}
          <div className="flex-shrink-0 w-[64px] border-r border-zinc-800 bg-zinc-950 flex flex-col">
            <div style={{ height: TRACK_HEIGHTS.ruler }} className="flex items-center justify-center border-b border-zinc-800">
              <span className="text-[9px] text-zinc-500 font-mono">时间轴</span>
            </div>
            <div style={{ height: TRACK_HEIGHTS.video }} className="flex items-center justify-center border-b border-zinc-800">
              <Film className="size-3.5 text-zinc-400" />
            </div>
            <div style={{ height: TRACK_HEIGHTS.audio }} className="flex items-center justify-center border-b border-zinc-800">
              <Music className="size-3.5 text-zinc-400" />
            </div>
            <div style={{ height: TRACK_HEIGHTS.subtitle }} className="flex items-center justify-center">
              <Subtitles className="size-3.5 text-zinc-400" />
            </div>
          </div>

          {/* Scrollable tracks area */}
          <div ref={tracksRef} className="flex-1 overflow-x-auto overflow-y-hidden">
            <div style={{ width: totalWidth, minHeight: '100%' }} className="relative">
              {/* Ruler */}
              <div
                className="border-b border-zinc-800 bg-zinc-950/80 relative cursor-pointer"
                style={{ height: TRACK_HEIGHTS.ruler }}
                onClick={handleRulerClick}
              >
                {Array.from({ length: Math.ceil(totalDuration) + 1 }).map((_, i) => {
                  const x = i * zoom
                  const isMajor = i % 5 === 0
                  return (
                    <div key={i} className="absolute top-0" style={{ left: x }}>
                      <div className={`h-full ${isMajor ? 'border-l border-zinc-600' : 'border-l border-zinc-800'}`} />
                      {isMajor && (
                        <span className="absolute top-1 left-1 text-[9px] text-zinc-500 font-mono whitespace-nowrap">
                          {formatTime(i)}
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>

              {/* Video track */}
              <div
                className="relative border-b border-zinc-800"
                style={{ height: TRACK_HEIGHTS.video }}
              >
                {storyboards.map((sb, i) => {
                  const pos = clipPositions[i]
                  if (!pos) return null
                  const status = getStoryboardStatus(sb)
                  const isSelected = selectedClipId === sb.id
                  const isDragging = dragIndex === i
                  const isDragOver = dragOverIndex === i

                  return (
                    <ContextMenu key={sb.id}>
                      <ContextMenuTrigger asChild>
                        <motion.div
                          layout
                          draggable
                          onDragStart={(e) => handleDragStart(e as unknown as React.DragEvent, i)}
                          onDragOver={(e) => handleDragOver(e as unknown as React.DragEvent, i)}
                          onDragLeave={handleDragLeave}
                          onDrop={(e) => handleDrop(e as unknown as React.DragEvent, i)}
                          onDragEnd={handleDragEnd}
                          onClick={() => {
                            store.setSelectedClipId(sb.id)
                            onSelectStoryboard?.(sb)
                          }}
                          className={`absolute top-1 bottom-1 rounded-md border cursor-pointer transition-all duration-150 overflow-hidden
                            ${STATUS_COLORS[status]}
                            ${isSelected ? 'ring-2 ring-white/60 ring-offset-1 ring-offset-zinc-950 z-10' : ''}
                            ${isDragging ? 'opacity-50 scale-95' : ''}
                            ${isDragOver ? 'ring-2 ring-yellow-400' : ''}
                            border-l-[3px] ${STATUS_BORDER_COLORS[status]}
                            hover:brightness-110
                          `}
                          style={{
                            left: pos.start,
                            width: pos.width,
                          }}
                        >
                          {/* Clip content */}
                          <div className="flex items-center h-full gap-1 px-1.5 overflow-hidden">
                            {/* Thumbnail */}
                            {sb.firstFrameUrl ? (
                              <div className="flex-shrink-0 w-10 h-10 rounded overflow-hidden bg-zinc-800">
                                <img
                                  src={sb.firstFrameUrl}
                                  alt={`Shot ${sb.shotNumber}`}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            ) : (
                              <div className="flex-shrink-0 w-10 h-10 rounded bg-zinc-800 flex items-center justify-center">
                                <span className="text-[10px] text-zinc-500 font-bold">{sb.shotNumber}</span>
                              </div>
                            )}

                            {/* Info */}
                            <div className="flex-1 min-w-0 flex flex-col justify-center">
                              <div className="flex items-center gap-1">
                                <span className="text-[10px] font-bold text-zinc-100">#{sb.shotNumber}</span>
                                <span className="text-[9px] text-zinc-400 truncate">{shotTypeLabel(sb.shotType)}</span>
                              </div>
                              <div className="flex items-center gap-1">
                                <span className="text-[9px] text-zinc-500">{sb.duration.toFixed(1)}s</span>
                                {sb.dialogueChar && (
                                  <span className="text-[9px] text-zinc-400 truncate">· {sb.dialogueChar}</span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Right resize handle */}
                          <div
                            className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/20 z-20"
                            onMouseDown={(e) => handleResizeStart(e, i, 'right')}
                          />

                          {/* Left resize handle */}
                          <div
                            className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/20 z-20"
                            onMouseDown={(e) => handleResizeStart(e, i, 'left')}
                          />
                        </motion.div>
                      </ContextMenuTrigger>

                      <ContextMenuContent className="w-48">
                        <ContextMenuItem onClick={() => onSelectStoryboard?.(sb)}>
                          <Film className="size-3.5 mr-2" />
                          查看详情
                        </ContextMenuItem>
                        <ContextMenuSeparator />
                        <ContextMenuSub>
                          <ContextMenuSubTrigger>
                            <ArrowRightLeft className="size-3.5 mr-2" />
                            添加转场
                          </ContextMenuSubTrigger>
                          <ContextMenuSubContent>
                            {(Object.entries(TRANSITION_LABELS) as [TransitionType, string][]).map(([type, label]) => (
                              <ContextMenuItem
                                key={type}
                                onClick={() => {
                                  if (i < storyboards.length - 1) {
                                    store.addTransition({
                                      type,
                                      duration: type === 'cut' ? 0 : 1,
                                      fromShotId: sb.id,
                                      toShotId: storyboards[i + 1].id,
                                    })
                                    toast({ title: `已添加${label}转场` })
                                  }
                                }}
                              >
                                <span className="mr-2">{TRANSITION_ICONS[type]}</span>
                                {label}
                              </ContextMenuItem>
                            ))}
                          </ContextMenuSubContent>
                        </ContextMenuSub>
                        {store.getTransitionBetween(sb.id, storyboards[i + 1]?.id) && (
                          <ContextMenuItem
                            onClick={() => {
                              const t = store.getTransitionBetween(sb.id, storyboards[i + 1]?.id)
                              if (t) store.removeTransition(t.id)
                              toast({ title: '转场已移除' })
                            }}
                          >
                            <Trash2 className="size-3.5 mr-2" />
                            移除转场
                          </ContextMenuItem>
                        )}
                        <ContextMenuSeparator />
                        <ContextMenuItem
                          className="text-red-400"
                          onClick={async () => {
                            if (onUpdateStoryboard) {
                              await onUpdateStoryboard(sb.id, { duration: Math.max(0.5, sb.duration - 0.5) })
                            }
                          }}
                        >
                          缩短 0.5s
                        </ContextMenuItem>
                        <ContextMenuItem
                          onClick={async () => {
                            if (onUpdateStoryboard) {
                              await onUpdateStoryboard(sb.id, { duration: sb.duration + 0.5 })
                            }
                          }}
                        >
                          延长 0.5s
                        </ContextMenuItem>
                      </ContextMenuContent>
                    </ContextMenu>
                  )
                })}

                {/* Transition indicators */}
                {storyboards.map((sb, i) => {
                  if (i >= storyboards.length - 1) return null
                  const transition = store.transitions.find(
                    (t) => t.fromShotId === sb.id && t.toShotId === storyboards[i + 1].id
                  )
                  if (!transition || transition.type === 'cut') return null

                  const pos = clipPositions[i]
                  if (!pos) return null
                  const transitionX = pos.end - (transition.duration * zoom * 0.5)
                  const transitionWidth = transition.duration * zoom

                  return (
                    <Tooltip key={`transition-${transition.id}`}>
                      <TooltipTrigger asChild>
                        <div
                          className="absolute top-0 bottom-0 bg-yellow-500/20 border-l border-r border-yellow-500/40 flex items-center justify-center cursor-pointer hover:bg-yellow-500/30"
                          style={{ left: transitionX, width: transitionWidth }}
                          onDoubleClick={() => {
                            store.removeTransition(transition.id)
                            toast({ title: '转场已移除' })
                          }}
                        >
                          <span className="text-[9px] text-yellow-400 font-medium">
                            {TRANSITION_ICONS[transition.type]} {transition.duration.toFixed(1)}s
                          </span>
                        </div>
                      </TooltipTrigger>
                      <TooltipContent side="top" sideOffset={4}>
                        <p className="text-xs">{TRANSITION_LABELS[transition.type]} · {transition.duration.toFixed(1)}s</p>
                        <p className="text-[10px] text-zinc-400">双击移除转场</p>
                      </TooltipContent>
                    </Tooltip>
                  )
                })}

                {/* Drag indicator */}
                {dragOverIndex !== null && dragIndex !== null && dragOverIndex !== dragIndex && (
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-yellow-400 z-20"
                    style={{
                      left: dragOverIndex > dragIndex
                        ? clipPositions[dragOverIndex]?.end ?? 0
                        : clipPositions[dragOverIndex]?.start ?? 0,
                    }}
                  />
                )}
              </div>

              {/* Audio track */}
              <div
                className="relative border-b border-zinc-800"
                style={{ height: TRACK_HEIGHTS.audio }}
              >
                {storyboards.map((sb, i) => {
                  const pos = clipPositions[i]
                  if (!pos) return null
                  const audioClip = getAudioForStoryboard(sb.id)
                  if (!audioClip) return null

                  const hasAudio = !!sb.ttsAudioUrl
                  const barCount = Math.max(5, Math.floor(pos.width / 4))

                  return (
                    <div
                      key={`audio-${sb.id}`}
                      className={`absolute top-1 bottom-1 rounded border transition-colors cursor-move
                        ${hasAudio
                          ? 'bg-teal-900/40 border-teal-700/40 hover:bg-teal-900/60'
                          : 'bg-zinc-900/30 border-zinc-800/40'
                        }`}
                      style={{
                        left: pos.start + (audioClip.offsetMs / 1000) * zoom,
                        width: pos.width,
                      }}
                    >
                      {/* Waveform bars */}
                      <div className="flex items-end h-full px-1 gap-[1px]">
                        {audioClip.waveform.slice(0, barCount).map((amp, bi) => (
                          <div
                            key={bi}
                            className={`flex-1 rounded-t-sm transition-colors ${hasAudio ? 'bg-teal-500/60' : 'bg-zinc-700/30'}`}
                            style={{ height: `${amp * 100}%` }}
                          />
                        ))}
                      </div>

                      {/* Volume indicator */}
                      <div className="absolute bottom-0.5 right-1 flex items-center gap-0.5">
                        {audioClip.volume > 0 ? (
                          <Volume2 className="size-2.5 text-teal-400/60" />
                        ) : (
                          <VolumeX className="size-2.5 text-zinc-600" />
                        )}
                        <span className="text-[8px] text-zinc-500">{Math.round(audioClip.volume * 100)}%</span>
                      </div>

                      {/* Volume slider on hover */}
                      <div className="absolute inset-0 opacity-0 hover:opacity-100 transition-opacity bg-zinc-950/80 flex items-center justify-center gap-2 z-10">
                        <Volume2 className="size-3 text-zinc-400" />
                        <Slider
                          value={[audioClip.volume * 100]}
                          onValueChange={([v]) => store.setAudioClipVolume(sb.id, v / 100)}
                          min={0}
                          max={100}
                          step={5}
                          className="w-20"
                        />
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Subtitle track */}
              <div
                className="relative"
                style={{ height: TRACK_HEIGHTS.subtitle }}
              >
                {storyboards.map((sb, i) => {
                  const pos = clipPositions[i]
                  if (!pos) return null
                  const subtitle = getSubtitleForStoryboard(sb.id)
                  const isEditing = editingSubtitleId === subtitle?.id

                  return (
                    <div
                      key={`subtitle-${sb.id}`}
                      className="absolute top-0.5 bottom-0.5 rounded border border-zinc-800/60 bg-amber-900/20 overflow-hidden"
                      style={{ left: pos.start, width: pos.width }}
                    >
                      {isEditing ? (
                        <Input
                          value={editingSubtitleText}
                          onChange={(e) => setEditingSubtitleText(e.target.value)}
                          onBlur={() => subtitle && handleSubtitleSave(subtitle.id, sb.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && subtitle) {
                              handleSubtitleSave(subtitle.id, sb.id)
                            }
                            if (e.key === 'Escape') setEditingSubtitleId(null)
                          }}
                          className="h-full text-[10px] bg-amber-900/40 border-amber-600/40 text-amber-100 px-1"
                          autoFocus
                        />
                      ) : (
                        <div
                          className="h-full flex items-center px-1.5 cursor-text hover:bg-amber-900/30"
                          onDoubleClick={() => {
                            if (subtitle) {
                              handleSubtitleDoubleClick(subtitle.id, subtitle.text)
                            }
                          }}
                        >
                          <span className="text-[10px] text-amber-300/70 truncate">
                            {subtitle?.text || sb.dialogue || '—'}
                          </span>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>

              {/* Playhead */}
              <div
                className="absolute top-0 bottom-0 z-30 pointer-events-none"
                style={{ left: currentTime * zoom }}
              >
                {/* Playhead handle */}
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3 h-3 bg-red-500 rounded-full" />
                {/* Playhead line */}
                <div className="w-0.5 h-full bg-red-500/60" />
              </div>
            </div>
          </div>
        </div>
      </div>
  )
}
