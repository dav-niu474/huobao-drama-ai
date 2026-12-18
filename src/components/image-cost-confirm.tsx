'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { estimateImageCost, formatMoney } from '@/lib/image-cost'

type Pending = { count: number; label: string; episodeId?: string; dramaId?: string; resolve: (ok: boolean) => void }
type CostInfo = { configured: boolean; name?: string; model?: string; imageUnitPrice?: number | null; imagePriceCurrency?: string }

let listener: ((p: Pending) => void) | null = null

/** Ask before generating images. Resolves false on cancel (no request is sent). */
export function requestImageCostConfirm(count: number, label: string, context?: { episodeId?: string; dramaId?: string }): Promise<boolean> {
  if (count <= 0) return Promise.resolve(false)
  if (!listener) return Promise.resolve(true)
    return new Promise((resolve) => listener!({ count, label, ...context, resolve }))
}

export function ImageCostConfirmDialog() {
  const [pending, setPending] = useState<Pending | null>(null)
  const [cost, setCost] = useState<CostInfo | null>(null)

  useEffect(() => {
    listener = (p) => { setCost(null); setPending(p) }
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

  const close = (ok: boolean) => { pending?.resolve(ok); setPending(null) }
  const total = pending && cost ? estimateImageCost(pending.count, cost.imageUnitPrice) : null

  return (
    <Dialog open={pending !== null} onOpenChange={(open) => { if (!open) close(false) }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>确认生成图片</DialogTitle>
          <DialogDescription>{pending?.label}</DialogDescription>
        </DialogHeader>
        {pending && (
          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">预计张数</span><span className="font-medium tabular-nums">{pending.count} 张</span></div>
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
                    <div className="flex justify-between border-t border-border pt-1.5"><span className="text-muted-foreground">预计费用</span><span className="font-semibold tabular-nums">{formatMoney(total, cost.imagePriceCurrency)}</span></div>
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
          <Button onClick={() => close(true)}>确认生成</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
