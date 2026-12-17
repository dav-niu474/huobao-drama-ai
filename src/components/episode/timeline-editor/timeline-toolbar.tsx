import {
  Play,
  Pause,
  Square,
  ZoomIn,
  ZoomOut,
  Magnet,
  Download,
  SkipBack,
  SkipForward,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'
import { formatTime } from './constants'

interface TimelineToolbarProps {
  playbackState: 'stopped' | 'playing' | 'paused'
  currentTime: number
  duration: number
  zoom: number
  snapToGrid: boolean
  totalClips: number
  onPlay: () => void
  onPause: () => void
  onStop: () => void
  onSetTime: (time: number) => void
  onSetZoom: (zoom: number) => void
  onSetSnapToGrid: (snap: boolean) => void
  onExport: () => void
}

export function TimelineToolbar({
  playbackState,
  currentTime,
  duration,
  zoom,
  snapToGrid,
  totalClips,
  onPlay,
  onPause,
  onStop,
  onSetTime,
  onSetZoom,
  onSetSnapToGrid,
  onExport,
}: TimelineToolbarProps) {
  return (
    <div className="flex-shrink-0 border-b border-zinc-800 bg-zinc-950 px-3 py-1.5 flex items-center gap-2">
      {/* Playback controls */}
      <div className="flex items-center gap-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-7 text-zinc-300 hover:text-white hover:bg-zinc-800"
              onClick={onStop}
            >
              <Square className="size-3" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>停止</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className={`size-8 ${playbackState === 'playing' ? 'text-emerald-400 bg-emerald-500/10' : 'text-zinc-300 hover:text-white hover:bg-zinc-800'}`}
              onClick={playbackState === 'playing' ? onPause : onPlay}
            >
              {playbackState === 'playing' ? <Pause className="size-4" /> : <Play className="size-4" />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>{playbackState === 'playing' ? '暂停' : '播放'}</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-7 text-zinc-300 hover:text-white hover:bg-zinc-800"
              onClick={() => onSetTime(0)}
            >
              <SkipBack className="size-3" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>回到开头</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-7 text-zinc-300 hover:text-white hover:bg-zinc-800"
              onClick={() => onSetTime(duration)}
            >
              <SkipForward className="size-3" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>跳到末尾</TooltipContent>
        </Tooltip>
      </div>

      <Separator orientation="vertical" className="h-5 bg-zinc-800" />

      {/* Current time */}
      <div className="font-mono text-xs text-zinc-300 min-w-[80px] text-center bg-zinc-900 rounded px-2 py-0.5">
        {formatTime(currentTime)}
      </div>

      <Separator orientation="vertical" className="h-5 bg-zinc-800" />

      {/* Zoom controls */}
      <div className="flex items-center gap-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-7 text-zinc-300 hover:text-white hover:bg-zinc-800"
              onClick={() => onSetZoom(zoom - 10)}
            >
              <ZoomOut className="size-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>缩小</TooltipContent>
        </Tooltip>

        <Slider
          value={[zoom]}
          onValueChange={([v]) => onSetZoom(v)}
          min={20}
          max={300}
          step={5}
          className="w-20"
        />

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-7 text-zinc-300 hover:text-white hover:bg-zinc-800"
              onClick={() => onSetZoom(zoom + 10)}
            >
              <ZoomIn className="size-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>放大</TooltipContent>
        </Tooltip>
      </div>

      <Separator orientation="vertical" className="h-5 bg-zinc-800" />

      {/* Snap to grid */}
      <div className="flex items-center gap-1.5">
        <Magnet className={`size-3.5 ${snapToGrid ? 'text-emerald-400' : 'text-zinc-500'}`} />
        <Switch
          checked={snapToGrid}
          onCheckedChange={onSetSnapToGrid}
          className="scale-75"
        />
        <Label className="text-[10px] text-zinc-500 cursor-pointer">吸附</Label>
      </div>

      <Separator orientation="vertical" className="h-5 bg-zinc-800" />

      {/* Clip count */}
      <Badge variant="outline" className="text-[10px] px-1.5 py-0 border-zinc-700 text-zinc-400">
        {totalClips} 镜头
      </Badge>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Export */}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="size-7 text-zinc-400 hover:text-white hover:bg-zinc-800 gap-1"
            onClick={onExport}
          >
            <Download className="size-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>导出时间线配置</TooltipContent>
      </Tooltip>
    </div>
  )
}
