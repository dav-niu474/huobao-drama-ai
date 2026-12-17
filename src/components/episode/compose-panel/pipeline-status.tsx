import { Card, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Clapperboard, Image as ImageIcon, Video, Mic, Layers } from 'lucide-react'
import type { ComposeStats } from './types'

export function ComposePipelineStatus({ totalShots, shotsWithImage, shotsWithVideo, shotsWithTts, shotsComposed, shotsWithDialogue, pipelinePercent }: ComposeStats) {
  const items = [
    [ImageIcon, '图片', shotsWithImage, totalShots],
    [Video, '视频', shotsWithVideo, totalShots],
    [Mic, '配音', shotsWithTts, shotsWithDialogue],
    [Layers, '合成', shotsComposed, shotsWithVideo],
  ] as const
  return (
    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
      {items.map(([Icon, label, value, denominator]) => (
        <Card key={label} className="border-border/50 py-0 gap-0"><CardContent className="p-3 text-center">
          <div className="flex items-center justify-center gap-1.5 mb-1"><Icon className="size-3.5 text-primary/70" /><span className="text-[10px] text-muted-foreground">{label}</span></div>
          <div className="text-lg font-bold">{value}<span className="text-xs font-normal text-muted-foreground">/{denominator}</span></div>
          <Progress value={denominator > 0 ? (value / denominator) * 100 : 0} className="h-1 mt-1.5" />
        </CardContent></Card>
      ))}
      <Card className="border-border/50 py-0 gap-0 sm:col-span-1 col-span-2"><CardContent className="p-3 text-center">
        <div className="flex items-center justify-center gap-1.5 mb-1"><Clapperboard className="size-3.5 text-primary/70" /><span className="text-[10px] text-muted-foreground">总进度</span></div>
        <div className="text-lg font-bold">{pipelinePercent}<span className="text-xs font-normal text-muted-foreground">%</span></div>
        <Progress value={pipelinePercent} className="h-1 mt-1.5" />
      </CardContent></Card>
    </div>
  )
}
