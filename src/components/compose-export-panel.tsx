'use client'

import { Download, Film } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  buildComposePlan,
  exportEdl,
  exportJianyingDraft,
  exportSrt,
  type ComposePlan,
} from '@/lib/compose-export'
import type { Storyboard } from '@/lib/store'

export interface ComposeExportPanelProps {
  storyboards: readonly Storyboard[]
  title?: string
}

type ExportFormat = 'srt' | 'edl' | 'json'

/** Use the browser's local calendar date, preserving Chinese titles. */
export function composeExportFilename(title: string | undefined, format: ExportFormat, date: Date): string {
  const cleaned = Array.from(title ?? '').map((char) =>
    char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127 || /[<>:"/\\|?*]/.test(char) ? '_' : char,
  ).join('').trim().replace(/^[. ]+|[. ]+$/g, '')
  const name = Array.from(cleaned || '星幕剧场').slice(0, 100).join('').replace(/[. ]+$/g, '')
  const day = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
  return name + '_' + day + '.' + format
}

export function formatComposeTime(seconds: number): string {
  const milliseconds = Number.isFinite(seconds) ? Math.max(0, Math.round(seconds * 1000)) : 0
  const hours = Math.floor(milliseconds / 3_600_000)
  const minutes = Math.floor(milliseconds % 3_600_000 / 60_000)
  const secs = Math.floor(milliseconds % 60_000 / 1000)
  return [hours, minutes, secs].map((value) => String(value).padStart(2, '0')).join(':')
    + '.' + String(milliseconds % 1000).padStart(3, '0')
}

/** Keep original shot numbers alongside the plan's sequential clip order. */
export function buildComposeExportView(storyboards: readonly Storyboard[]) {
  const ordered = storyboards.map((storyboard, index) => ({
    ...storyboard,
    shotNumber: Number.isFinite(storyboard.shotNumber) ? storyboard.shotNumber : index + 1,
  })).sort((a, b) => a.shotNumber - b.shotNumber)
  const plan = buildComposePlan(ordered)
  return {
    plan,
    rows: plan.clips.map((clip, index) => ({ ...clip, shotNumber: ordered[index].shotNumber })),
  }
}

export function composeExportSummary(plan: ComposePlan) {
  const estimatedCount = plan.clips.filter((clip) => clip.estimated).length
  return {
    count: plan.clips.length + ' 个片段',
    duration: formatComposeTime(plan.totalDuration) + '（' + Number(plan.totalDuration.toFixed(3)) + ' 秒）',
    missingVideo: plan.missing.video.length ? '缺失视频镜头号：' + plan.missing.video.join('、') : '视频素材齐全',
    missingAudio: plan.missing.audio.length ? '缺失音频镜头号：' + plan.missing.audio.join('、') : '音频素材齐全',
    estimate: estimatedCount ? estimatedCount + ' 个镜头未填写有效时长，按每镜头 5 秒估算；总时长包含估算值。' : null,
  }
}

export function ComposeExportPanel({ storyboards, title }: ComposeExportPanelProps) {
  const { plan, rows } = buildComposeExportView(storyboards)
  const summary = composeExportSummary(plan)
  const exportTitle = title?.trim() || '星幕剧场'

  const download = (format: ExportFormat) => {
    if (!plan.clips.length) return
    const content = format === 'srt' ? exportSrt(plan)
      : format === 'edl' ? exportEdl(plan, exportTitle)
        : JSON.stringify(exportJianyingDraft(plan, exportTitle), null, 2)
    const blob = new Blob([content], { type: format === 'json' ? 'application/json;charset=utf-8' : 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = composeExportFilename(exportTitle, format, new Date())
    document.body.appendChild(anchor)
    try {
      anchor.click()
    } finally {
      anchor.remove()
      // Allow the browser to start reading the Blob before releasing it.
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
  }

  return (
    <section aria-label="合成导出" className="space-y-4 rounded-xl border border-slate-800 bg-slate-950 p-4 text-slate-100 shadow-2xl">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold tracking-tight">合成导出</h2>
          <p className="break-words text-xs text-slate-400">{exportTitle} · 按镜头顺序整理时间轴，下载字幕与剪辑文件</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={!rows.length} onClick={() => download('srt')} className="bg-cyan-600 text-white hover:bg-cyan-500"><Download aria-hidden="true" className="size-4" />SRT 字幕</Button>
          <Button type="button" variant="outline" disabled={!rows.length} onClick={() => download('edl')} className="border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 hover:text-slate-100"><Download aria-hidden="true" className="size-4" />EDL</Button>
          <Button type="button" variant="outline" disabled={!rows.length} onClick={() => download('json')} className="border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 hover:text-slate-100"><Download aria-hidden="true" className="size-4" />剪映草稿 JSON</Button>
        </div>
      </div>

      {!rows.length ? (
        <div className="rounded-lg border border-dashed border-slate-700 p-12 text-center text-sm text-slate-400">
          <Film aria-hidden="true" className="mx-auto mb-2 size-8 text-slate-600" />
          <p>暂无分镜，添加分镜后即可查看合成计划并导出。</p>
        </div>
      ) : (
        <>
          <div className="rounded-lg border border-slate-800 bg-slate-900 p-3">
            <h3 className="mb-3 text-sm font-medium">合成计划摘要</h3>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-xs text-slate-400">片段数</dt><dd className="mt-1 font-medium text-cyan-300">{summary.count}</dd></div>
              <div><dt className="text-xs text-slate-400">总时长</dt><dd className="mt-1 tabular-nums">{summary.duration}</dd></div>
            </dl>
            <div className="mt-3 space-y-1 border-t border-slate-800 pt-3 text-xs">
              <p className={plan.missing.video.length ? 'text-amber-300' : 'text-slate-400'}>{summary.missingVideo}</p>
              <p className={plan.missing.audio.length ? 'text-amber-300' : 'text-slate-400'}>{summary.missingAudio}</p>
              {summary.estimate && <p className="text-amber-300">{summary.estimate}</p>}
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-800">
            <table className="w-full min-w-[720px] text-left text-sm">
              <caption className="sr-only">合成片段列表，时间格式为时:分:秒.毫秒</caption>
              <thead className="bg-slate-900 text-xs text-slate-400">
                <tr>{['镜头号', '时长', '起点', '终点', '字幕', '素材状态'].map((label) => <th key={label} scope="col" className="px-3 py-2 font-medium">{label}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {rows.map((clip) => (
                  <tr key={clip.order} className="align-top hover:bg-slate-900/50">
                    <th scope="row" className="whitespace-nowrap px-3 py-3 font-medium">镜头 {clip.shotNumber}</th>
                    <td className="px-3 py-3"><span className="whitespace-nowrap tabular-nums">{Number(clip.duration.toFixed(3))} 秒</span>{clip.estimated && <Badge variant="outline" className="mt-1 border-amber-900 text-amber-300">估算</Badge>}</td>
                    <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-slate-300">{formatComposeTime(clip.start)}</td>
                    <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-slate-300">{formatComposeTime(clip.end)}</td>
                    <td className="min-w-48 max-w-md whitespace-pre-wrap break-words px-3 py-3 text-slate-300">{clip.subtitle.trim() ? clip.subtitle : <span className="text-slate-500">无字幕</span>}</td>
                    <td className="px-3 py-3"><div className="flex flex-wrap gap-1">
                      {!clip.videoUrl && <Badge variant="outline" className="border-amber-900 text-amber-300">缺失视频</Badge>}
                      {!clip.audioUrl && <Badge variant="outline" className="border-amber-900 text-amber-300">缺失音频</Badge>}
                      {clip.videoUrl && clip.audioUrl && <Badge variant="outline" className="border-slate-700 text-slate-300">素材齐全</Badge>}
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-500">文件在浏览器本地生成。EDL 使用 24 帧/秒时间码；剪映草稿包含素材地址与时间轴，缺失素材可在剪辑软件中补齐。</p>
        </>
      )}
    </section>
  )
}
