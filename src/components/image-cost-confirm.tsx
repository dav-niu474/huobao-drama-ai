'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { estimateImageCost, formatMoney } from '@/lib/image-cost'

type Options = { prompt: string; quality: 'standard' | 'high'; count: number }
type Pending = { count: number; label: string; episodeId?: string; dramaId?: string; initialPrompt?: string; allowCandidates?: boolean; defaultQuality?: 'standard' | 'high'; referenceNotice?: string; resolve: (value: boolean | Options) => void }
type CostInfo = { configured: boolean; name?: string; model?: string; imageUnitPrice?: number | null; imagePriceCurrency?: string }

let listener: ((p: Pending) => void) | null = null
export function requestImageGenerationOptions(input: { label: string; episodeId?: string; dramaId?: string; initialPrompt: string; allowCandidates?: boolean; defaultQuality?: 'standard' | 'high'; referenceNotice?: string }): Promise<null | Options> {
  if (!listener) return Promise.resolve({ prompt: input.initialPrompt, quality: input.defaultQuality || 'standard', count: 1 })
  return new Promise((resolve) => listener!({ ...input, count: 1, resolve: (value) => resolve(value === false ? null : value as Options) }))
}

/** Ask before generating images. Resolves false on cancel (no request is sent). */
export function requestImageCostConfirm(count: number, label: string, context?: { episodeId?: string; dramaId?: string; referenceNotice?: string }): Promise<boolean> {
  if (count <= 0) return Promise.resolve(false)
  if (!listener) return Promise.resolve(true)
    return new Promise((resolve) => listener!({ count, label, ...context, resolve: (value) => resolve(value === true) }))
}

export function ImageCostConfirmDialog() {
  const [pending, setPending] = useState<Pending | null>(null)
  const [prompt, setPrompt] = useState('')
  const [quality, setQuality] = useState<'standard' | 'high'>('standard')
  const [count, setCount] = useState(1)
  const [cost, setCost] = useState<CostInfo | null>(null)

  useEffect(() => {
    listener = (p) => { setCost(null); setPending(p); setPrompt(p.initialPrompt || ''); setQuality(p.defaultQuality || 'standard'); setCount(p.count) }
    return () => { listener = null }
  }, [])

  useEffect(() => {
    if (!pending) return
    let alive = true
    const params = new URLSearchParams()
    if (pending.episodeId) params.set('episodeId', pending.episodeId)
    if (pending.dramaId) params.set('dramaId', pending.dramaId)
    fetch(`/api/settings/image-cost${params.toString() ? `?${params}` : ''}`)
      .then((r) => (r.ok ? r.json() : { configured: false }))
      .then((d) => { if (alive) setCost(d) })
      .catch(() => { if (alive) setCost({ configured: false }) })
    return () => { alive = false }
  }, [pending])

  const close = (ok: boolean | Options) => { pending?.resolve(ok); setPending(null) }
  const total = pending && cost ? (estimateImageCost(pending.initialPrompt !== undefined ? count : pending.count, cost.imageUnitPrice) ?? null) : null

  return (
    <Dialog open={pending !== null} onOpenChange={(open) => { if (!open) close(false) }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>确认生成图片</DialogTitle>
          <DialogDescription>{pending?.label}</DialogDescription>
        </DialogHeader>
        {pending && (
          <div className="space-y-1.5 text-sm">
            {pending.initialPrompt !== undefined && <div className="space-y-2"><label className="text-xs font-medium">提示词</label><textarea className="min-h-20 w-full rounded-md border bg-background p-2 text-xs" value={prompt} onChange={(e) => setPrompt(e.target.value)} /><label className="text-xs font-medium">质量</label><select className="h-8 w-full rounded-md border bg-background px-2 text-xs" value={quality} onChange={(e) => setQuality(e.target.value as 'standard' | 'high')}><option value="standard">标准</option><option value="high">高质量</option></select>{pending.allowCandidates && <><label className="text-xs font-medium">候选数</label><select className="h-8 w-full rounded-md border bg-background px-2 text-xs" value={count} onChange={(e) => setCount(Number(e.target.value))}>{[1,2,3,4].map(n => <option key={n} value={n}>{n} 张</option>)}</select></>}</div>}
            {pending.referenceNotice && <div className="flex justify-between gap-3"><span className="shrink-0 text-muted-foreground">参考图</span><span className="text-right text-xs">{pending.referenceNotice}</span></div>}
            <div className="flex justify-between"><span className="text-muted-foreground">预计张数</span><span className="font-medium tabular-nums">{pending.initialPrompt !== undefined ? (pending.allowCandidates ? count : 1) : pending.count} 张</span></div>
            {cost === null ? (
              <p className="text-xs text-muted-foreground">正在读取供应商单价…</p>
            ) : !cost.configured ? (
              <p className="text-xs text-muted-foreground">尚未配置图片供应商，生成可能会失败。请先在设置中添加图片供应商。</p>
            ) : (
              <>
                <div className="flex justify-between gap-3"><span className="text-muted-foreground">供应商 / 模型</span><span className="truncate text-right">{cost.name}{cost.model ? ` · ${cost.model}` : ''}</span></div>
                {total !== null ? (
                  <>
                    <div className="flex justify-between"><span className="text-muted-foreground">单价</span><span className="tabular-nums">{formatMoney(cost.imageUnitPrice!, cost.imagePriceCurrency)} / 张</span></div>
                    <div className="flex justify-between border-t border-border pt-1.5"><span className="text-muted-foreground">预计费用</span><span className="font-semibold tabular-nums">{formatMoney(total * (quality === 'high' && pending.initialPrompt !== undefined ? 1.5 : 1), cost.imagePriceCurrency)}</span></div>
                    <p className="text-[11px] text-muted-foreground">按你填写的单价估算，实际扣费以供应商为准。</p>
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground">单价未配置，无法估算金额。可在设置 → 供应商中填写图片单价。</p>
                )}
              </>
            )}
          </div>
        )}
        <DialogFooter className="gap-2 sm:gap-1">
          <Button variant="ghost" onClick={() => close(false)}>取消</Button>
          <Button onClick={() => close(pending?.initialPrompt !== undefined ? { prompt, quality, count: pending.allowCandidates ? count : 1 } : true)}>确认生成</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
