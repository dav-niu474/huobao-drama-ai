import { Slider } from '@/components/ui/slider'
import { Separator } from '@/components/ui/separator'
import { formatTime } from './constants'

export interface TimelineStatusBarProps {
  currentTime: number
  duration: number
  zoom: number
  totalClips: number
  totalTransitions: number
  onSetZoom: (zoom: number) => void
}

export function TimelineStatusBar({ currentTime, duration, zoom, totalClips, totalTransitions, onSetZoom }: TimelineStatusBarProps) {
  return (
    <div className="flex-shrink-0 border-t border-zinc-800 bg-zinc-950 px-3 py-1.5 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <span className="text-[10px] text-zinc-500 font-mono">{formatTime(currentTime)} / {formatTime(duration)}</span>
        <Separator orientation="vertical" className="h-3 bg-zinc-800" />
        <span className="text-[10px] text-zinc-500">{totalClips} 个镜头</span>
        <Separator orientation="vertical" className="h-3 bg-zinc-800" />
        <span className="text-[10px] text-zinc-500">{totalTransitions} 个转场</span>
      </div>
      <div className="flex items-center gap-2">
        <span className="text-[10px] text-zinc-600">缩放 {Math.round(zoom)}px/s</span>
        <Slider value={[zoom]} onValueChange={([v]) => onSetZoom(v)} min={20} max={300} step={5} className="w-24" />
      </div>
    </div>
  )
}
