'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, ImageOff, Loader2, Search, UserRound } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { useToast } from '@/hooks/use-toast'
import { request } from '@/lib/api/client'
import { actors as actorApi } from '@/lib/api/actors'
import { completenessLabel, sortActors, type ActorMarketItem } from '@/lib/actor-market'

type Actor = ActorMarketItem & {
  id: string
  name: string
  referenceImages?: Array<{ url?: string; label?: string }> | null
  gender?: string | null
  height?: string | null
  bodyType?: string | null
  appearanceModel?: { temperament?: string[] | null; [key: string]: unknown } | null
  performanceModel?: Record<string, unknown> | null
  voiceModel?: Record<string, unknown> | null
  visualFingerprint?: unknown
  styleLock?: boolean
  status?: string
}

type MarketResponse = { actors?: Actor[]; page?: number; pageSize?: number; total?: number; totalPages?: number }

function tagsFor(actor: Actor): string[] {
  const tags = Array.isArray(actor.tags) ? actor.tags : []
  const temperament = Array.isArray(actor.appearanceModel?.temperament) ? actor.appearanceModel.temperament : []
  return [...new Set([...tags, ...temperament].filter((tag): tag is string => typeof tag === 'string'))]
}

function scoreFor(actor: Actor): number {
  const completeness = actor.completeness
  const score = typeof completeness === 'number' ? completeness : completeness?.score
  return typeof score === 'number' && Number.isFinite(score) ? score : 0
}

function portraitFor(actor: Actor): string | undefined {
  const image = actor.referenceImages?.find((item) => item?.url)
  return image?.url
}

export function ActorMarketPanel({ dramaId }: { dramaId?: string }) {
  const { toast } = useToast()
  const [q, setQ] = useState('')
  const [tag, setTag] = useState('')
  const [sortBy, setSortBy] = useState<'completeness' | 'newest'>('newest')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Actor | null>(null)
  const [roleName, setRoleName] = useState('')
  const [hiring, setHiring] = useState(false)

  const { data, isFetching: loading, error: queryError, refetch } = useQuery({
    queryKey: ['actor-market', page, q, tag],
    queryFn: async () => {
      const params = new URLSearchParams({ page: String(page), pageSize: '20' })
      if (q.trim()) params.set('q', q.trim())
      if (tag) params.set('tag', tag)
      const body = await request<MarketResponse>('/api/actors/market?' + params.toString())
      return {
        actors: body.actors ?? [],
        total: body.total ?? 0,
        totalPages: Math.max(1, body.totalPages ?? 1),
      }
    },
  })
  const actors = data?.actors ?? []
  const total = data?.total ?? 0
  const totalPages = data?.totalPages ?? 1
  const error = queryError instanceof Error ? queryError.message : queryError ? '演员市场加载失败' : ''

  const allTags = useMemo(() => Array.from(new Set(actors.flatMap(tagsFor))), [actors])
  const visibleActors = useMemo(() => sortActors(actors, sortBy), [actors, sortBy])

  const changeQuery = (value: string) => { setQ(value); setPage(1) }
  const changeTag = (value: string) => { setTag(value); setPage(1) }

  const openActor = (actor: Actor) => {
    setSelected(actor)
    setRoleName(actor.name)
  }

  const hire = async () => {
    if (!dramaId || !selected || !roleName.trim() || hiring) return
    setHiring(true)
    try {
      await actorApi.actors.hire(dramaId, { actorId: selected.id, roleName: roleName.trim() })
      toast({ title: '演员已雇佣进剧组' })
      setSelected(null)
    } catch (cause) {
      toast({ title: cause instanceof Error ? cause.message : '雇佣演员失败', variant: 'destructive' })
    } finally {
      setHiring(false)
    }
  }

  return (
    <section className="space-y-4 rounded-xl border border-slate-800 bg-slate-950 p-4 text-slate-100 shadow-2xl">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">演员市场</h2>
          <p className="text-xs text-slate-400">从公开演员库挑选适合故事的面孔</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-52 flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-slate-500" />
            <Input value={q} onChange={(event) => changeQuery(event.target.value)} placeholder="搜索姓名、年龄段或标签" className="h-9 border-slate-700 bg-slate-900 pl-8 text-slate-100 placeholder:text-slate-500" />
          </div>
          <select value={tag} onChange={(event) => changeTag(event.target.value)} className="h-9 rounded-md border border-slate-700 bg-slate-900 px-2 text-sm text-slate-200">
            <option value="">全部标签</option>
            {allTags.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <select value={sortBy} onChange={(event) => setSortBy(event.target.value as typeof sortBy)} className="h-9 rounded-md border border-slate-700 bg-slate-900 px-2 text-sm text-slate-200">
            <option value="newest">最新加入</option>
            <option value="completeness">完整度优先</option>
          </select>
        </div>
      </div>

      {loading && <div className="flex min-h-52 items-center justify-center text-sm text-slate-400"><Loader2 className="mr-2 size-5 animate-spin" />正在加载演员市场…</div>}
      {!loading && error && <div className="rounded-lg border border-red-900/70 bg-red-950/30 p-8 text-center text-sm text-red-200"><p>{error}</p><Button variant="outline" className="mt-3 border-red-800 text-red-100" onClick={() => void refetch()}>重新加载</Button></div>}
      {!loading && !error && !visibleActors.length && <div className="rounded-lg border border-dashed border-slate-700 p-12 text-center text-sm text-slate-400"><UserRound className="mx-auto mb-2 size-8 text-slate-600" />暂未找到符合条件的演员</div>}
      {!loading && !error && visibleActors.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visibleActors.map((actor) => {
            const score = scoreFor(actor)
            const portrait = portraitFor(actor)
            return <Card key={actor.id} onClick={() => openActor(actor)} className="group cursor-pointer overflow-hidden border-slate-800 bg-slate-900 py-0 text-slate-100 transition hover:-translate-y-0.5 hover:border-cyan-700">
              <div className="relative h-40 bg-slate-800">
                {portrait ? <img src={portrait} alt={actor.name + ' 定妆照'} className="h-full w-full object-cover transition group-hover:scale-[1.02]" /> : <div className="flex h-full items-center justify-center text-slate-600"><ImageOff className="size-10" /></div>}
                <Badge className="absolute right-2 top-2 border-slate-600 bg-slate-950/80 text-slate-200">{completenessLabel(score)}</Badge>
              </div>
              <CardContent className="space-y-2 p-3">
                <div className="flex items-start justify-between gap-2"><div><h3 className="font-medium">{actor.name}</h3><p className="text-xs text-slate-400">{actor.ageRange || '年龄段未填写'}{actor.gender ? ' · ' + actor.gender : ''}</p></div><span className="text-xs font-medium text-cyan-300">{score}%</span></div>
                <div className="flex min-h-5 flex-wrap gap-1">{tagsFor(actor).slice(0, 4).map((item) => <Badge key={item} variant="outline" className="border-slate-700 text-[11px] font-normal text-slate-300">{item}</Badge>)}</div>
                <Progress value={score} className="h-1.5 bg-slate-700 [&>div]:bg-cyan-500" />
              </CardContent>
            </Card>
          })}
        </div>
      )}

      {!loading && !error && <div className="flex items-center justify-between border-t border-slate-800 pt-3 text-xs text-slate-400"><span>共 {total} 位演员 · 第 {page} / {totalPages} 页</span><div className="flex gap-1"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} className="h-8 border-slate-700 bg-slate-900 text-slate-200"><ChevronLeft className="size-4" />上一页</Button><Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((value) => Math.min(totalPages, value + 1))} className="h-8 border-slate-700 bg-slate-900 text-slate-200">下一页<ChevronRight className="size-4" /></Button></div></div>}

      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto border-slate-700 bg-slate-950 text-slate-100 sm:max-w-lg">
          {selected && <><DialogHeader><DialogTitle>{selected.name}</DialogTitle></DialogHeader><div className="space-y-4">
            {portraitFor(selected) ? <img src={portraitFor(selected)} alt={selected.name + ' 定妆照'} className="h-56 w-full rounded-lg object-cover" /> : <div className="flex h-40 items-center justify-center rounded-lg bg-slate-900 text-slate-600"><ImageOff className="size-10" /></div>}
            <div className="grid grid-cols-2 gap-2 text-sm"><div><span className="text-slate-500">年龄段</span><p>{selected.ageRange || '未填写'}</p></div><div><span className="text-slate-500">性别</span><p>{selected.gender || '未填写'}</p></div><div><span className="text-slate-500">身高</span><p>{selected.height || '未填写'}</p></div><div><span className="text-slate-500">体型</span><p>{selected.bodyType || '未填写'}</p></div></div>
            <div><p className="mb-1 text-xs text-slate-500">气质标签</p><div className="flex flex-wrap gap-1">{tagsFor(selected).length ? tagsFor(selected).map((item) => <Badge key={item} variant="outline" className="border-slate-700 text-slate-300">{item}</Badge>) : <span className="text-sm text-slate-400">未填写</span>}</div></div>
            <div><div className="mb-1 flex justify-between text-xs"><span className="text-slate-500">资料完整度</span><span>{scoreFor(selected)}%</span></div><Progress value={scoreFor(selected)} className="bg-slate-800 [&>div]:bg-cyan-500" /></div>
            {dramaId && <div className="space-y-2 rounded-lg border border-cyan-900/70 bg-cyan-950/20 p-3"><p className="text-sm font-medium">雇佣进剧组</p><Input value={roleName} onChange={(event) => setRoleName(event.target.value)} placeholder="填写角色名" className="border-slate-700 bg-slate-900" /></div>}
          </div><DialogFooter>{dramaId && <Button onClick={() => void hire()} disabled={hiring || !roleName.trim()} className="bg-cyan-600 text-white hover:bg-cyan-500">{hiring && <Loader2 className="mr-2 size-4 animate-spin" />}雇佣进剧组</Button>}<Button variant="outline" onClick={() => setSelected(null)} className="border-slate-700 text-slate-200">关闭</Button></DialogFooter></>}
        </DialogContent>
      </Dialog>
    </section>
  )
}
