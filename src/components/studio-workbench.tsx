'use client'

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { Clapperboard, FileText, ImageIcon, MapPin, Maximize2, Mic, Minus, Plus, RotateCcw, Subtitles, Users } from 'lucide-react'
import { buildStudioGraph, layoutNodes, shotStatusSummary, type PositionedStudioNode, type StudioEdge, type StudioGraphInput, type StudioNode, type StudioNodeType } from '@/lib/studio-graph'

export interface StudioWorkbenchProps extends StudioGraphInput {
  dramaTitle?: string
  /** 用户选中分镜时传回原始 Storyboard.id；渲染和数据刷新不会触发。 */
  onSelectShot?: (shotId: string) => void
}

const NODE_TYPES = {
  script: { label: '剧本', icon: FileText, color: 'text-violet-300' },
  character: { label: '角色', icon: Users, color: 'text-sky-300' },
  scene: { label: '场景', icon: MapPin, color: 'text-emerald-300' },
  shot: { label: '分镜', icon: Clapperboard, color: 'text-amber-300' },
} satisfies Record<StudioNodeType, { label: string; icon: typeof FileText; color: string }>

const STATUS = new Map<string, { label: string; color: string }>([
  ['pending', { label: '待处理', color: 'bg-zinc-800 text-zinc-300' }],
  ['draft', { label: '草稿', color: 'bg-zinc-800 text-zinc-300' }],
  ['ready', { label: '已就绪', color: 'bg-emerald-950 text-emerald-300' }],
  ['queued', { label: '排队中', color: 'bg-amber-950 text-amber-300' }],
  ['processing', { label: '处理中', color: 'bg-amber-950 text-amber-300' }],
  ['generating', { label: '生成中', color: 'bg-amber-950 text-amber-300' }],
  ['completed', { label: '已完成', color: 'bg-emerald-950 text-emerald-300' }],
  ['failed', { label: '失败', color: 'bg-rose-950 text-rose-300' }],
  ['image_generated', { label: '已出图', color: 'bg-sky-950 text-sky-300' }],
  ['video_generated', { label: '已有视频', color: 'bg-emerald-950 text-emerald-300' }],
  ['composed', { label: '已合成', color: 'bg-violet-950 text-violet-300' }],
])

const INITIAL_VIEW = { x: 18, y: 12, scale: 0.65 }
const MIN_ZOOM = 0.1
const MAX_ZOOM = 2.5
const PIXELS_PER_SECOND = 32
const CONTROL = 'inline-flex size-7 items-center justify-center rounded text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-sky-400'

type View = typeof INITIAL_VIEW

function zoomAt(view: View, scale: number, x: number, y: number): View {
  const nextScale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, scale))
  const ratio = nextScale / view.scale
  return { x: x - (x - view.x) * ratio, y: y - (y - view.y) * ratio, scale: nextScale }
}

function seconds(value: number): string {
  return `${Number(value.toFixed(2))} 秒`
}

function timecode(value: number): string {
  const hundredths = Math.round(value * 100)
  const minutes = Math.floor(hundredths / 6000)
  return `${String(minutes).padStart(2, '0')}:${String(Math.floor(hundredths / 100) % 60).padStart(2, '0')}.${String(hundredths % 100).padStart(2, '0')}`
}

function StatusBadge({ status }: { status: string }) {
  const display = STATUS.get(status) ?? { label: '未知状态', color: 'bg-zinc-800 text-zinc-300' }
  return <span title={status} className={`inline-flex shrink-0 rounded px-1.5 py-0.5 text-[10px] leading-4 ${display.color}`}>{display.label}</span>
}

function Preview({ url, label, className = '' }: { url: string | null; label: string; className?: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  return (
    <span className={`relative flex items-center justify-center overflow-hidden bg-zinc-950 ${className}`}>
      {url && failedUrl !== url ? (
        <img src={url} alt={label} draggable={false} loading="lazy" decoding="async" className="size-full object-cover" onError={() => setFailedUrl(url)} />
      ) : (
        <span className="flex flex-col items-center gap-1 text-zinc-600">
          <ImageIcon className="size-5" aria-hidden="true" />
          <span className="text-[10px]">{url ? '图片不可用' : '暂无预览'}</span>
        </span>
      )}
    </span>
  )
}

function Detail({ label, children }: { label: string; children?: ReactNode }) {
  return (
    <div className="space-y-1.5 border-b border-zinc-800/70 py-3 last:border-b-0">
      <dt className="text-[10px] font-medium tracking-wider text-zinc-500">{label}</dt>
      <dd className="whitespace-pre-wrap break-words text-xs leading-relaxed text-zinc-300">{children || <span className="text-zinc-600">未填写</span>}</dd>
    </div>
  )
}

function Inspector({ node, linkedAssets, onSelect }: { node?: StudioNode; linkedAssets: StudioNode[]; onSelect: (node: StudioNode) => void }) {
  if (!node) return <p className="px-4 py-12 text-center text-xs leading-6 text-zinc-500">暂无可检查的内容<br />选择剧本、资产或分镜查看详情</p>
  const meta = node.metadata
  const references = [
    ...meta.referenceImages.map((url, index) => ({ url, label: `参考图 ${index + 1}` })),
    ...linkedAssets.flatMap((asset) => asset.metadata.referenceImages.map((url) => ({ url, label: asset.label }))),
  ].filter((reference, index, all) => all.findIndex((other) => other.url === reference.url) === index)

  return (
    <div className="p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className={`text-[10px] ${NODE_TYPES[node.type].color}`}>{NODE_TYPES[node.type].label}</span>
        <StatusBadge status={node.status} />
      </div>
      <h3 className="mb-3 break-words text-sm font-semibold text-zinc-100">{node.label}</h3>
      {node.type !== 'script' && <Preview key={node.id} url={node.thumbnailUrl} label={node.label} className="aspect-video w-full rounded-md border border-zinc-800" />}
      <dl>
        <Detail label="状态"><span>{STATUS.get(node.status)?.label ?? '未知状态'} <span className="text-zinc-500">（{node.status}）</span></span></Detail>
        {(node.type === 'script' || node.type === 'shot') && <Detail label="时长">{meta.duration ? seconds(meta.duration) : '未设置'}</Detail>}
        {node.type === 'script' ? (
          <>
            <Detail label="剧本正文">{meta.scriptContent}</Detail>
            {!meta.scriptContent && <Detail label="原始内容">{meta.rawContent}</Detail>}
          </>
        ) : (
          <>
            {meta.role && <Detail label="角色定位">{meta.role}</Detail>}
            {meta.timeOfDay && <Detail label="场景时间">{meta.timeOfDay}</Detail>}
            <Detail label="描述">{meta.description}</Detail>
            {meta.action && <Detail label="动作">{meta.action}</Detail>}
            <Detail label={node.type === 'scene' ? '场景提示词' : '图像提示词'}>{meta.imagePrompt || meta.prompt}</Detail>
          </>
        )}
        {node.type === 'shot' && (
          <>
            <Detail label="视频提示词">{meta.videoPrompt}</Detail>
            <Detail label="镜头语言">{[meta.shotType, meta.cameraAngle, meta.cameraMovement].filter(Boolean).join(' · ')}</Detail>
            <Detail label="台词">{meta.dialogue ? `${meta.dialogueChar ? `${meta.dialogueChar}：` : ''}${meta.dialogue}` : '无台词'}</Detail>
            <Detail label="配音 / 字幕">{meta.hasAudio ? '有配音' : '无配音'} · {meta.hasSubtitle ? '有字幕（来自台词）' : '无字幕'}</Detail>
          </>
        )}
      </dl>
      {node.type === 'shot' && (
        <div className="mt-4 space-y-2">
          <h4 className="text-[10px] text-zinc-500">关联资产 · 根据文字及参考图匹配</h4>
          {linkedAssets.length ? linkedAssets.map((asset) => (
            <button key={asset.id} type="button" className="mr-1 mb-1 rounded border border-zinc-700 px-2 py-1 text-[11px] text-zinc-300 hover:border-sky-500 focus-visible:outline-2 focus-visible:outline-sky-400" onClick={() => onSelect(asset)}>{asset.label}</button>
          )) : <p className="text-xs text-zinc-600">暂无匹配的资产</p>}
        </div>
      )}
      <div className="mt-4 space-y-2">
        <h4 className="text-[10px] text-zinc-500">参考图 · {references.length}</h4>
        {references.length ? (
          <div className="grid grid-cols-2 gap-2">
            {references.map(({ url, label }) => (
              <figure key={url} className="min-w-0">
                <Preview url={url} label={label} className="aspect-video w-full rounded border border-zinc-800" />
                <figcaption className="mt-1 truncate text-[10px] text-zinc-500">{label}</figcaption>
              </figure>
            ))}
          </div>
        ) : <p className="text-xs text-zinc-600">暂无参考图</p>}
      </div>
    </div>
  )
}

function edgePath(edge: StudioEdge, source: PositionedStudioNode, target: PositionedStudioNode): string {
  if (edge.type === 'sequence') {
    const x = source.x + source.width
    const y = source.y + source.height / 2
    // 从资产列上方绕行，避免剧本连线被资产卡片遮挡。
    return `M ${x} ${y} H ${x + 42} V 18 H ${target.x - 38} V ${target.y + 22} H ${target.x - 6}`
  }
  const x = source.x
  const y = source.y + source.height / 2
  const tx = target.x + target.width + 6
  const ty = target.y + target.height / 2
  const middle = (x + tx) / 2
  return `M ${x} ${y} C ${middle} ${y}, ${middle} ${ty}, ${tx} ${ty}`
}

/** 只读工作台：数据完全来自 props；本地状态仅用于选择、平移与缩放。 */
export function StudioWorkbench({ dramaTitle, episode, characters, scenes, storyboards, onSelectShot }: StudioWorkbenchProps) {
  const graph = useMemo(() => buildStudioGraph({ episode, characters, scenes, storyboards }), [episode, characters, scenes, storyboards])
  const nodes = useMemo(() => layoutNodes(graph.nodes), [graph.nodes])
  const nodeMap = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes])
  const summary = useMemo(() => shotStatusSummary(storyboards), [storyboards])
  const groups = useMemo(() => (['script', 'character', 'scene', 'shot'] as const).map((type) => ({ type, nodes: nodes.filter((node) => node.type === type) })), [nodes])
  const shots = groups[3].nodes
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = (selectedId ? nodeMap.get(selectedId) : undefined) ?? nodes[0]
  const [view, setView] = useState(INITIAL_VIEW)
  const [dragging, setDragging] = useState(false)
  const viewportRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ pointerId: number; clientX: number; clientY: number; x: number; y: number } | null>(null)
  const markerId = `studio-arrow-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const instructionsId = useId()
  const canvas = useMemo(() => ({
    width: Math.max(968, ...nodes.map((node) => node.x + node.width + 32)),
    height: Math.max(360, ...nodes.map((node) => node.y + node.height + 32)),
  }), [nodes])
  const linkedAssets = selected?.type === 'shot'
    ? graph.edges.filter((edge) => edge.source === selected.id && edge.type !== 'sequence').flatMap((edge) => {
      const node = nodeMap.get(edge.target)
      return node ? [node] : []
    })
    : []
  const timeline = useMemo(() => {
    let cursor = 0
    const clips = shots.map((node) => {
      // 未知时长使用一秒占位，界面明确标注，不把占位时长当作真实时长。
      const duration = node.metadata.duration ?? 1
      const clip = { node, start: cursor, duration, width: duration * PIXELS_PER_SECOND }
      cursor += duration
      return clip
    })
    return { clips, duration: cursor, unknown: clips.filter(({ node }) => node.metadata.duration == null).length }
  }, [shots])

  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault()
      if (dragRef.current) return
      const bounds = viewport.getBoundingClientRect()
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? bounds.height : 1)
      const factor = Math.exp(-Math.max(-160, Math.min(160, delta)) * 0.002)
      setView((current) => zoomAt(current, current.scale * factor, event.clientX - bounds.left, event.clientY - bounds.top))
    }
    // React 的滚轮委托可能为 passive；原生监听确保缩放时页面不跟着滚动。
    viewport.addEventListener('wheel', handleWheel, { passive: false })
    return () => viewport.removeEventListener('wheel', handleWheel)
  }, [])

  function selectNode(node: StudioNode, reveal = false) {
    setSelectedId(node.id)
    if (node.type === 'shot' && node.sourceId) onSelectShot?.(node.sourceId)
    const positioned = nodeMap.get(node.id)
    const viewport = viewportRef.current
    if (reveal && positioned && viewport) {
      setView((current) => ({
        ...current,
        x: viewport.clientWidth / 2 - (positioned.x + positioned.width / 2) * current.scale,
        y: viewport.clientHeight / 2 - (positioned.y + positioned.height / 2) * current.scale,
      }))
    }
  }

  function zoom(factor: number) {
    const viewport = viewportRef.current
    if (viewport) setView((current) => zoomAt(current, current.scale * factor, viewport.clientWidth / 2, viewport.clientHeight / 2))
  }

  function fitCanvas() {
    const viewport = viewportRef.current
    if (!viewport) return
    const scale = Math.max(MIN_ZOOM, Math.min(1, (viewport.clientWidth - 32) / canvas.width, (viewport.clientHeight - 32) / canvas.height))
    setView({ scale, x: (viewport.clientWidth - canvas.width * scale) / 2, y: (viewport.clientHeight - canvas.height * scale) / 2 })
  }

  function startPan(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !event.isPrimary || (event.target as Element).closest('button')) return
    event.preventDefault()
    event.currentTarget.focus({ preventScroll: true })
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = { pointerId: event.pointerId, clientX: event.clientX, clientY: event.clientY, x: view.x, y: view.y }
    setDragging(true)
  }

  function movePan(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    setView((current) => ({ ...current, x: drag.x + event.clientX - drag.clientX, y: drag.y + event.clientY - drag.clientY }))
  }

  function stopPan(event: PointerEvent<HTMLDivElement>) {
    if (dragRef.current?.pointerId !== event.pointerId) return
    dragRef.current = null
    setDragging(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }

  function keyboardPan(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return
    const offsets: Record<string, [number, number]> = { ArrowLeft: [48, 0], ArrowRight: [-48, 0], ArrowUp: [0, 48], ArrowDown: [0, -48] }
    const offset = offsets[event.key]
    if (offset) {
      event.preventDefault()
      setView((current) => ({ ...current, x: current.x + offset[0], y: current.y + offset[1] }))
    } else if (['+', '=', '-', '0', 'Home'].includes(event.key)) {
      event.preventDefault()
      if (event.key === '0') setView(INITIAL_VIEW)
      else if (event.key === 'Home') fitCanvas()
      else zoom(event.key === '-' ? 1 / 1.2 : 1.2)
    }
  }

  return (
    <section aria-label="星幕剧场画布工作台" className="w-full min-w-0 overflow-hidden border border-zinc-800 bg-[#101114] text-zinc-200">
      <div className="grid" style={{ height: 'min(880px, calc(100dvh - 32px))', minHeight: 480, gridTemplateColumns: 'minmax(148px, 0.72fr) minmax(0, 2fr) minmax(208px, 0.88fr)', gridTemplateRows: '44px minmax(0, 1fr) 148px' }}>
        <header className="col-span-3 flex min-w-0 items-center gap-3 border-b border-zinc-800 px-4">
          <Clapperboard className="size-5 shrink-0 text-sky-400" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-semibold">{dramaTitle || '星幕剧场'} <span className="ml-2 text-[10px] font-normal tracking-widest text-zinc-500">StarStage 2.0</span></h1>
            <p className="truncate text-[10px] text-zinc-500">{groups[0].nodes[0]?.label || '未选择剧集'} · 画布工作台</p>
          </div>
          <span className="rounded border border-zinc-700 px-2 py-1 text-[10px] text-zinc-400">只读</span>
        </header>

        <aside aria-label="剧集与资产树" className="min-h-0 overflow-y-auto border-r border-zinc-800 bg-zinc-950/30 py-3">
          <h2 className="mb-3 px-3 text-[10px] font-semibold tracking-widest text-zinc-500">剧集与资产</h2>
          {groups.map(({ type, nodes: group }) => {
            const Icon = NODE_TYPES[type].icon
            return (
              <details key={type} open className="mb-3">
                <summary className="cursor-pointer select-none px-3 py-1.5 text-[11px] font-medium text-zinc-400">{type === 'script' ? '当前剧集' : NODE_TYPES[type].label} <span className="ml-1 text-zinc-600">{group.length}</span></summary>
                <ul className="mt-1 space-y-0.5 px-2">
                  {group.map((node) => (
                    <li key={node.id}>
                      <button type="button" aria-pressed={selected?.id === node.id} title={node.label} onClick={() => selectNode(node, true)} className={`flex w-full items-center gap-2 rounded px-2 py-2 text-left text-[11px] focus-visible:outline-2 focus-visible:outline-sky-400 ${selected?.id === node.id ? 'bg-sky-500/10 text-sky-200' : 'text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-200'}`}>
                        <Icon className={`size-3.5 shrink-0 ${NODE_TYPES[type].color}`} aria-hidden="true" />
                        <span className="min-w-0 flex-1 truncate">{type === 'shot' && <span className="mr-1 font-mono text-zinc-500">{String(node.metadata.order).padStart(2, '0')}</span>}{node.label}</span>
                        {type === 'shot' && <span className="shrink-0 font-mono text-[10px] text-zinc-500">{node.metadata.duration ? `${node.metadata.duration}s` : '待定'}</span>}
                      </button>
                    </li>
                  ))}
                  {!group.length && <li className="px-2 py-2 text-[11px] text-zinc-600">暂无{type === 'script' ? '剧集' : NODE_TYPES[type].label}</li>}
                </ul>
              </details>
            )
          })}
        </aside>

        <main aria-label="关系画布" className="flex min-h-0 min-w-0 flex-col">
          <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-zinc-800 px-3">
            <h2 className="text-[11px] font-medium text-zinc-400">关系画布 <span className="ml-1 text-zinc-600">{nodes.length} 节点</span></h2>
            <div className="flex items-center gap-0.5">
              <button type="button" className={CONTROL} title="缩小" aria-label="缩小画布" onClick={() => zoom(1 / 1.2)}><Minus className="size-3.5" /></button>
              <output aria-label="画布缩放比例" className="w-10 text-center font-mono text-[10px] text-zinc-400">{Math.round(view.scale * 100)}%</output>
              <button type="button" className={CONTROL} title="放大" aria-label="放大画布" onClick={() => zoom(1.2)}><Plus className="size-3.5" /></button>
              <button type="button" className={CONTROL} title="适应画布（Home）" aria-label="适应全部节点" onClick={fitCanvas}><Maximize2 className="size-3.5" /></button>
              <button type="button" className={CONTROL} title="重置视图（0）" aria-label="重置画布视图" onClick={() => setView(INITIAL_VIEW)}><RotateCcw className="size-3.5" /></button>
            </div>
          </div>
          <div ref={viewportRef} role="region" aria-label="可平移缩放的节点画布" aria-describedby={instructionsId} tabIndex={0} onPointerDown={startPan} onPointerMove={movePan} onPointerUp={stopPan} onPointerCancel={stopPan} onLostPointerCapture={stopPan} onKeyDown={keyboardPan} className="relative min-h-0 flex-1 overflow-hidden outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-sky-600" style={{ touchAction: 'none', cursor: dragging ? 'grabbing' : 'grab', backgroundImage: 'radial-gradient(circle, #2b2c32 1px, transparent 1px)', backgroundSize: `${24 * view.scale}px ${24 * view.scale}px`, backgroundPosition: `${view.x}px ${view.y}px` }}>
            {!nodes.length && <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 text-zinc-600"><Clapperboard className="size-9" /><p className="text-xs">暂无剧集、资产或分镜数据</p></div>}
            <div className="absolute left-0 top-0 origin-top-left" style={{ width: canvas.width, height: canvas.height, transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}>
              <svg width={canvas.width} height={canvas.height} aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-visible">
                <defs><marker id={markerId} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M 0 0 L 7 3.5 L 0 7 z" fill="context-stroke" /></marker></defs>
                {graph.edges.map((edge) => {
                  const source = nodeMap.get(edge.source)
                  const target = nodeMap.get(edge.target)
                  if (!source || !target) return null
                  const active = source.id === selected?.id || target.id === selected?.id
                  return <path key={edge.id} d={edgePath(edge, source, target)} fill="none" stroke={edge.type === 'sequence' ? '#a78bfa' : edge.type === 'character' ? '#7dd3fc' : '#6ee7b7'} strokeWidth={active ? 2 : 1.25} strokeLinejoin="round" opacity={active ? 0.85 : 0.25} strokeDasharray={edge.type === 'sequence' ? '5 4' : undefined} markerEnd={`url(#${markerId})`}><title>{`${edge.type === 'sequence' ? `剧本顺序 ${edge.order}` : '分镜引用'}：${source.label} → ${target.label}`}</title></path>
                })}
              </svg>
              {nodes.length > 0 && [{ x: 32, label: '01 / 剧本' }, { x: 368, label: '02 / 资产' }, { x: 704, label: '03 / 分镜' }].map(({ x, label }) => <span key={label} className="pointer-events-none absolute top-10 text-[11px] tracking-widest text-zinc-500" style={{ left: x }}>{label}</span>)}
              {nodes.map((node) => {
                const Icon = NODE_TYPES[node.type].icon
                const meta = node.metadata
                return (
                  <button key={node.id} type="button" aria-label={`${NODE_TYPES[node.type].label}：${node.label}`} aria-pressed={selected?.id === node.id} onClick={() => selectNode(node)} className={`absolute flex cursor-pointer select-none flex-col overflow-hidden rounded-md border bg-[#191b20] text-left shadow-lg focus-visible:outline-2 focus-visible:outline-sky-300 ${selected?.id === node.id ? 'border-sky-400 ring-1 ring-sky-400/30' : 'border-zinc-700 hover:border-zinc-500'}`} style={{ left: node.x, top: node.y, width: node.width, height: node.height }}>
                    <span className="flex h-9 w-full shrink-0 items-center gap-2 border-b border-zinc-800 px-3">
                      <Icon className={`size-3.5 shrink-0 ${NODE_TYPES[node.type].color}`} aria-hidden="true" />
                      <span className="flex-1 text-[10px] text-zinc-400">{NODE_TYPES[node.type].label}{node.type === 'shot' ? ` ${String(meta.order).padStart(2, '0')}` : ''}</span>
                      <StatusBadge status={node.status} />
                    </span>
                    {node.type === 'script' ? <span className="m-3 line-clamp-4 h-24 text-[11px] leading-6 text-zinc-400">{meta.scriptContent || meta.rawContent || '暂无剧本内容'}</span> : <Preview url={node.thumbnailUrl} label={node.label} className="h-24 w-full shrink-0" />}
                    <span className="flex w-full min-w-0 flex-1 flex-col justify-center gap-1 px-3 py-2">
                      <span className="truncate text-xs font-medium text-zinc-200">{node.label}</span>
                      <span className="flex items-center gap-2 text-[10px] text-zinc-500">
                        {node.type === 'shot' ? <><span>{meta.duration ? seconds(meta.duration) : '时长待定'}</span><span>{meta.hasAudio ? '配音 ✓' : '无配音'}</span><span>{meta.hasSubtitle ? '字幕 ✓' : '无字幕'}</span></> : <span className="truncate">{meta.description || meta.timeOfDay || (node.type === 'script' ? `${shots.length} 个分镜` : '选择查看详情')}</span>}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
          <div id={instructionsId} className="flex h-7 shrink-0 items-center justify-between border-t border-zinc-800 px-3 text-[10px] text-zinc-600"><span>拖拽空白平移 · 滚轮缩放 · 方向键平移</span><span>虚线：剧本顺序 · 实线：资产引用</span></div>
        </main>

        <aside aria-label="节点检查器" className="flex min-h-0 flex-col border-l border-zinc-800 bg-zinc-950/30">
          <h2 className="flex h-10 shrink-0 items-center border-b border-zinc-800 px-4 text-[11px] font-medium text-zinc-400">检查器</h2>
          <div className="min-h-0 flex-1 overflow-y-auto"><Inspector node={selected} linkedAssets={linkedAssets} onSelect={(node) => selectNode(node, true)} /></div>
        </aside>

        <footer aria-label="分镜时间线" className="col-span-3 flex min-h-0 min-w-0 flex-col border-t border-zinc-700 bg-[#141519]">
          <div className="flex h-9 shrink-0 items-center gap-3 border-b border-zinc-800 px-4">
            <h2 className="text-[11px] font-medium">分镜时间线</h2>
            <span className="font-mono text-[10px] text-zinc-500">{shots.length} 段 · {seconds(timeline.duration)}{timeline.unknown ? `（含 ${timeline.unknown} 段各 1 秒占位）` : ''}</span>
            <div className="ml-auto flex items-center gap-2">{Object.entries(summary).map(([status, count]) => <span key={status} className="flex items-center gap-1 text-[10px] text-zinc-500"><StatusBadge status={status} />{count}</span>)}</div>
          </div>
          {timeline.clips.length ? (
            <div className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden px-4 py-2">
              <div className="relative" style={{ width: Math.max(1, timeline.duration * PIXELS_PER_SECOND), minWidth: '100%' }}>
                <div aria-hidden="true" className="relative h-5 border-b border-zinc-800">
                  {timeline.clips.map(({ node, start }) => <span key={node.id} className="absolute border-l border-zinc-700 pl-1 font-mono text-[9px] text-zinc-600" style={{ left: start * PIXELS_PER_SECOND }}>{timecode(start)}</span>)}
                </div>
                <div className="mt-1 flex h-16">
                  {timeline.clips.map(({ node, width }) => {
                    const meta = node.metadata
                    const label = `${node.label} · ${meta.duration ? seconds(meta.duration) : '时长未设置，按 1 秒占位'} · ${meta.hasAudio ? '有配音' : '无配音'} · ${meta.hasSubtitle ? '有字幕' : '无字幕'}`
                    return (
                      <button key={node.id} type="button" title={label} aria-label={label} aria-pressed={selected?.id === node.id} onClick={() => selectNode(node, true)} className={`relative flex min-w-0 shrink-0 flex-col justify-between overflow-hidden rounded py-1.5 text-left ring-1 ring-inset focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-sky-300 ${selected?.id === node.id ? 'ring-sky-400 bg-sky-950/70' : 'ring-zinc-700 bg-zinc-800/70 hover:ring-zinc-500'}`} style={{ width, boxSizing: 'border-box' }}>
                        <span className="block w-full truncate px-2 text-[10px] text-zinc-300"><span className="mr-1 font-mono text-sky-400">{String(meta.order).padStart(2, '0')}</span>{node.label}</span>
                        <span className="flex items-center gap-2 whitespace-nowrap px-2 text-[9px]">
                          <span className={meta.hasAudio ? 'flex items-center gap-0.5 text-emerald-300' : 'flex items-center gap-0.5 text-zinc-500'}><Mic className="size-3 shrink-0" aria-hidden="true" />{meta.hasAudio ? '有' : '无'}</span>
                          <span className={meta.hasSubtitle ? 'flex items-center gap-0.5 text-sky-300' : 'flex items-center gap-0.5 text-zinc-500'}><Subtitles className="size-3 shrink-0" aria-hidden="true" />{meta.hasSubtitle ? '有' : '无'}</span>
                          <span className="font-mono text-zinc-500">{meta.duration ? `${meta.duration}s` : '?'}</span>
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          ) : <div className="flex flex-1 items-center justify-center text-xs text-zinc-600">暂无分镜，时间线为空</div>}
          <div className="flex h-5 shrink-0 items-center gap-4 border-t border-zinc-800 px-4 text-[9px] text-zinc-600"><span>片段宽度按时长比例显示</span><span>配音：音频已就绪 · 字幕：已有台词文本</span><span className="ml-auto">只读预览</span></div>
        </footer>
      </div>
    </section>
  )
}
