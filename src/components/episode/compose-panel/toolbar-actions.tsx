import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Download, Eye, Layers, Loader2 } from 'lucide-react'
import type { ComposePanelChildProps } from './types'

export function ComposeToolbar({ ffmpegAvailable, episodeVideoUrl, shotsWithVideo, shotsComposed, composingAll, composing, aiLoading, videoShots, exporting, perms, handleComposeAll, handleStartPreview, handleExport }: Pick<ComposePanelChildProps, 'ffmpegAvailable' | 'episodeVideoUrl' | 'composingAll' | 'composing' | 'aiLoading' | 'exporting' | 'perms' | 'handleComposeAll' | 'handleStartPreview' | 'handleExport'> & { shotsWithVideo: number; shotsComposed: number; videoShots: unknown[] }) {
  return <div className="flex min-w-0 items-center gap-2 flex-wrap">
    {!ffmpegAvailable && !episodeVideoUrl && <p className="text-[10px] text-muted-foreground">暂无整集成片可导出。请在下方逐镜下载视频后自行合并。</p>}
    <Button size="sm" variant="outline" onClick={() => handleComposeAll()} disabled={composingAll || !!composing || aiLoading || shotsWithVideo === 0} className="amber-glow">{composingAll || composing ? <Loader2 className="size-3.5 animate-spin" /> : <Layers className="size-3.5" />}{' '}一键合成{shotsWithVideo > 0 && shotsComposed < shotsWithVideo && <Badge variant="secondary" className="text-[9px] px-1 py-0 ml-1">{shotsWithVideo - shotsComposed}</Badge>}</Button>
    <Button size="sm" variant="outline" onClick={handleStartPreview} disabled={videoShots.length === 0}><Eye className="size-3.5" />{' '}预览完整视频</Button>
    <Button size="sm" onClick={handleExport} disabled={exporting || videoShots.length === 0} className={perms.canExport ? 'amber-glow' : ''} variant={perms.canExport ? 'default' : 'outline'}>{exporting ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}{' '}{perms.canExport ? '导出成片' : '导出（需专业版）'}</Button>
  </div>
}
