import { useEffect, useMemo, useRef, useState } from 'react'
import type React from 'react'
import type { Storyboard } from '@/lib/store'
import { useTimelineStore } from '../timeline-store'
import { useToast } from '@/hooks/use-toast'

export function useTimelineEditor(
  storyboards: Storyboard[],
  episodeId: string,
  onUpdateStoryboard?: (id: string, data: Partial<Storyboard>) => Promise<void>,
  onReorderStoryboards?: (orderedIds: string[]) => Promise<void>,
) {
  const { toast } = useToast()
  const tracksRef = useRef<HTMLDivElement>(null)
  const playIntervalRef = useRef<NodeJS.Timeout | null>(null)
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)
  const [editingSubtitleId, setEditingSubtitleId] = useState<string | null>(null)
  const [editingSubtitleText, setEditingSubtitleText] = useState('')

  const store = useTimelineStore()
  const { playbackState, currentTime, duration, zoom, snapToGrid, selectedClipId } = store

  useEffect(() => {
    store.initAudioFromStoryboards(storyboards)
    store.initSubtitlesFromStoryboards(storyboards)
  }, [storyboards.length])

  const totalDuration = useMemo(() => {
    let dur = 0
    for (const sb of storyboards) {
      dur += sb.duration ?? 3
    }
    return dur + 2
  }, [storyboards])

  useEffect(() => {
    store.setDuration(totalDuration)
  }, [totalDuration])

  useEffect(() => {
    if (playbackState === 'playing') {
      playIntervalRef.current = setInterval(() => {
        store.setCurrentTime(Math.min(store.currentTime + 0.05, store.duration))
        if (store.currentTime >= store.duration) {
          store.stop()
        }
      }, 50)
    } else {
      if (playIntervalRef.current) {
        clearInterval(playIntervalRef.current)
        playIntervalRef.current = null
      }
    }
    return () => {
      if (playIntervalRef.current) clearInterval(playIntervalRef.current)
    }
  }, [playbackState, store.currentTime, store.duration])

  useEffect(() => {
    if (playbackState === 'playing' && tracksRef.current) {
      const playheadX = currentTime * zoom
      const scrollLeft = tracksRef.current.scrollLeft
      const viewWidth = tracksRef.current.clientWidth
      if (playheadX > scrollLeft + viewWidth - 100 || playheadX < scrollLeft) {
        tracksRef.current.scrollLeft = playheadX - 100
      }
    }
  }, [currentTime, playbackState, zoom])

  const clipPositions = useMemo(() => {
    const positions: { start: number; width: number; end: number }[] = []
    let currentX = 0
    for (let i = 0; i < storyboards.length; i++) {
      const dur = storyboards[i]?.duration ?? 3
      const width = dur * zoom
      positions.push({ start: currentX, width, end: currentX + width })
      currentX += width
    }
    return positions
  }, [storyboards, zoom])

  const handleRulerClick = (e: React.MouseEvent) => {
    if (!tracksRef.current) return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - rect.left + (tracksRef.current?.scrollLeft ?? 0)
    const time = Math.max(0, Math.min(x / zoom, duration))
    store.setCurrentTime(time)
  }

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault()
      const delta = e.deltaY > 0 ? -5 : 5
      store.setZoom(zoom + delta)
    }
  }

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDragIndex(index)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', index.toString())
  }

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    setDragOverIndex(index)
  }

  const handleDragLeave = () => {
    setDragOverIndex(null)
  }

  const handleDrop = async (e: React.DragEvent, toIndex: number) => {
    e.preventDefault()
    const fromIndex = dragIndex
    setDragIndex(null)
    setDragOverIndex(null)

    if (fromIndex === null || fromIndex === toIndex) return

    const newStoryboards = [...storyboards]
    const [moved] = newStoryboards.splice(fromIndex, 1)
    newStoryboards.splice(toIndex, 0, moved)

    const orderedIds = newStoryboards.map((sb) => sb.id)

    if (onReorderStoryboards) {
      try {
        await onReorderStoryboards(orderedIds)
        toast({ title: '镜头顺序已更新' })
      } catch (err) {
        toast({ title: '排序失败', description: String(err), variant: 'destructive' })
      }
    }
  }

  const handleDragEnd = () => {
    setDragIndex(null)
    setDragOverIndex(null)
  }

  const handleResizeStart = (e: React.MouseEvent, index: number, side: 'left' | 'right') => {
    e.stopPropagation()
    e.preventDefault()

    const startX = e.clientX
    const startDuration = storyboards[index]?.duration ?? 3

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const deltaPx = moveEvent.clientX - startX
      const deltaSeconds = deltaPx / zoom

      let newDuration = startDuration
      if (side === 'right') {
        newDuration = Math.max(0.5, startDuration + deltaSeconds)
      } else {
        newDuration = Math.max(0.5, startDuration - deltaSeconds)
      }

      if (snapToGrid) {
        newDuration = Math.round(newDuration * 2) / 2
      }

      if (onUpdateStoryboard && storyboards[index]) {
        onUpdateStoryboard(storyboards[index].id, { duration: newDuration })
      }
    }

    const handleMouseUp = () => {
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
    }

    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)
  }

  const handleSubtitleDoubleClick = (subtitleId: string, text: string) => {
    setEditingSubtitleId(subtitleId)
    setEditingSubtitleText(text)
  }

  const handleSubtitleSave = (subtitleId: string, storyboardId: string) => {
    store.updateSubtitle(subtitleId, editingSubtitleText)
    if (onUpdateStoryboard) {
      onUpdateStoryboard(storyboardId, { dialogue: editingSubtitleText })
    }
    setEditingSubtitleId(null)
  }

  const handleExportConfig = () => {
    const config = {
      storyboards: storyboards.map((sb, i) => ({
        id: sb.id,
        shotNumber: i + 1,
        duration: sb.duration,
        shotType: sb.shotType,
        transition: store.transitions.find((t) => t.fromShotId === sb.id) || null,
      })),
      transitions: store.transitions,
      audioClips: store.audioClips,
      subtitles: store.subtitles,
    }
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `timeline-config-${episodeId}.json`
    a.click()
    URL.revokeObjectURL(url)
    toast({ title: '时间线配置已导出' })
  }

  const getSubtitleForStoryboard = (storyboardId: string) => {
    return store.subtitles.find((s) => s.storyboardId === storyboardId)
  }

  const getAudioForStoryboard = (storyboardId: string) => {
    return store.audioClips.find((ac) => ac.storyboardId === storyboardId)
  }

  return {
    store,
    toast,
    tracksRef,
    playbackState,
    currentTime,
    duration,
    zoom,
    snapToGrid,
    selectedClipId,
    totalDuration,
    totalWidth: Math.max(totalDuration * zoom, 800),
    clipPositions,
    dragIndex,
    dragOverIndex,
    editingSubtitleId,
    editingSubtitleText,
    setEditingSubtitleId,
    setEditingSubtitleText,
    handleRulerClick,
    handleWheel,
    handleDragStart,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleDragEnd,
    handleResizeStart,
    handleSubtitleDoubleClick,
    handleSubtitleSave,
    handleExportConfig,
    getSubtitleForStoryboard,
    getAudioForStoryboard,
  }
}
