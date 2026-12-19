'use client'
import { useState } from 'react'
import { motion } from 'framer-motion'
import {
  BookOpen, ChevronDown, Eye, Image as ImageIcon, Loader2, Lock, LockOpen,
  Package, Save, Sparkles, Upload, Wand2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Progress } from '@/components/ui/progress'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { panelVariants } from './helpers'
import { requestImageGenerationOptions } from '@/components/image-cost-confirm'
import { referenceLockNotice } from '@/lib/reference-lock'
import { useToast } from '@/hooks/use-toast'
import type { PropImagesPanelProps } from './types'
import {
  PROP_BIBLE_FIELDS,
  PROP_BIBLE_FIELD_LABELS,
  assessPropBible,
  compilePropSheetPrompt,
  parseColorScript,
  parsePropBible,
  type PropBible,
} from '@/lib/asset-bible'

type Prop = PropImagesPanelProps['props'][number]
type BibleFieldKey = (typeof PROP_BIBLE_FIELDS)[number]

const FIELD_PLACEHOLDERS: Record<BibleFieldKey, string> = {
  type: '如：民国黄铜怀表，圆形表盘',
  materials: '如：黄铜表壳、玻璃表蒙、牛皮表链',
  scale: '如：掌心大小，直径约五厘米',
  palette: '如：做旧黄铜金配深棕',
  eraWear: '如：边缘氧化发暗，表链有使用痕迹',
  signatureDetails: '如：表盖刻梅花纹，指针停在三点零七分',
  taboos: '绝不能出现的元素，如现代电子屏幕',
}

const errText = (e: unknown) =>
  e instanceof Error ? e.message
    : typeof e === 'string' ? e
    : e && typeof e === 'object' && 'error' in e ? String((e as { error?: unknown }).error)
    : String(e)
const repairText = (e: unknown) => {
  const message = errText(e)
  if (/修复路径|一键补全|补全/.test(message)) return message
  if (/额度|quota|余额|credit|limit/i.test(message)) return `${message}。修复路径：检查额度或切换可用供应商后重试。`
  if (/圣经|bible|描述/.test(message)) return `${message}。修复路径：补全道具圣经（类型、材质、标志细节）后再生成。`
  return `${message}。修复路径：依次检查额度、模型参数和道具圣经后再重试。`
}

/** 存量无 bible 时返回干净空圣经，不用旧描述拼凑填充。 */
const bibleOf = (prop: Prop): PropBible => parsePropBible(prop.bible)
const hasBible = (prop: Prop) =>
  (prop.bibleVersion ?? 0) > 0 || PROP_BIBLE_FIELDS.some((f) => bibleOf(prop)[f]?.trim())

type BibleDraft = Record<BibleFieldKey, string>
const draftFromBible = (b: PropBible): BibleDraft =>
  Object.fromEntries(PROP_BIBLE_FIELDS.map((f) => [f, b[f] || ''])) as BibleDraft
const bibleFromDraft = (d: BibleDraft): PropBible =>
  parsePropBible(Object.fromEntries(PROP_BIBLE_FIELDS.map((f) => [f, d[f].trim()])))

/** 成本弹窗明示参考锁定状态：已锁定/未锁定/未上传三种都要说清，仍按 1 张计费。 */
export function propReferenceNotice(prop: Prop): string {
  return referenceLockNotice(prop) ?? '未上传参考图，本次仅按道具圣经生成，仍按 1 张计费'
}

export function PropImagesPanel(props: PropImagesPanelProps) {
  const { props: propList, aiLoading, uploadingField, handleUpload, onRefresh, dramaId, episodeId } = props
  const { toast } = useToast()
  const [preview, setPreview] = useState<{ url: string; label: string } | null>(null)
  const [bibleOpen, setBibleOpen] = useState<Record<string, boolean>>({})
  const [compileOpen, setCompileOpen] = useState<Record<string, boolean>>({})
  const [bibleDrafts, setBibleDrafts] = useState<Record<string, BibleDraft>>({})
  const [savingBible, setSavingBible] = useState<string | null>(null)
  const [completing, setCompleting] = useState<string | null>(null)
  const [generating, setGenerating] = useState<string | null>(null)
  const [lockingRef, setLockingRef] = useState<string | null>(null)
  const [stale, setStale] = useState<Record<string, boolean>>({})

  const bibleDraft = (prop: Prop): BibleDraft => bibleDrafts[prop.id] || draftFromBible(bibleOf(prop))
  const setBibleField = (prop: Prop, key: BibleFieldKey, value: string) =>
    setBibleDrafts((old) => ({ ...old, [prop.id]: { ...bibleDraft(prop), [key]: value } }))
  const clearBibleDraft = (id: string) =>
    setBibleDrafts((old) => { const next = { ...old }; delete next[id]; return next })

  const saveBible = async (prop: Prop) => {
    setSavingBible(prop.id)
    try {
      const bible = bibleFromDraft(bibleDraft(prop))
      const r = await fetch('/api/props/' + prop.id, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bible }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error([d.error, d.fix && `修复路径：${d.fix}`].filter(Boolean).join('；') || '保存圣经失败 (HTTP ' + r.status + ')')
      clearBibleDraft(prop.id)
      if (prop.sheetImageUrl || prop.imageUrl) setStale((old) => ({ ...old, [prop.id]: true }))
      toast({ title: '道具圣经已保存', description: '下游分镜将引用新版圣经，已有设定图建议重新生成。' })
      await onRefresh?.()
    } catch (e) {
      toast({ title: '保存道具圣经失败', description: repairText(e), variant: 'destructive' })
    } finally { setSavingBible(null) }
  }

  const completeBible = async (prop: Prop) => {
    setCompleting(prop.id)
    try {
      const r = await fetch('/api/ai/complete-bible', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'prop', id: prop.id }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error([d.error, d.fix && `修复路径：${d.fix}`].filter(Boolean).join('；') || '补全圣经失败 (HTTP ' + r.status + ')')
      clearBibleDraft(prop.id)
      setBibleOpen((old) => ({ ...old, [prop.id]: true }))
      if (prop.sheetImageUrl || prop.imageUrl) setStale((old) => ({ ...old, [prop.id]: true }))
      const score = d.assessment?.score
      toast({
        title: '道具圣经已补全',
        description: typeof score === 'number' ? `完整度 ${Math.round(score)}%，请核对字段后生成设定图。` : '请核对字段后生成设定图。',
      })
      await onRefresh?.()
    } catch (e) {
      toast({ title: '一键补全圣经失败', description: repairText(e), variant: 'destructive' })
    } finally { setCompleting(null) }
  }

  const toggleReferenceLock = async (prop: Prop) => {
    setLockingRef(prop.id)
    try {
      const r = await fetch('/api/props/' + prop.id, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ styleLock: !prop.styleLock }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(d.error || '操作失败 (HTTP ' + r.status + ')')
      toast({
        title: prop.styleLock ? '参考图已解锁' : '参考图已锁定',
        description: prop.styleLock ? '生成不再以参考图作输入，参考图保留可重新锁定' : '后续生成将以参考图作参考输入',
      })
      await onRefresh?.()
    } catch (e) {
      toast({ title: '参考图锁定操作失败', description: repairText(e), variant: 'destructive' })
    } finally { setLockingRef(null) }
  }

  const generateSheet = async (prop: Prop) => {
    // 一张设定图定版：成本弹窗固定 1 张（不开放候选数），弹窗张数=实际生成数。
    const options = await requestImageGenerationOptions({
      label: '生成「' + prop.name + '」道具设定图',
      dramaId, episodeId,
      initialPrompt: [prop.name, prop.description].filter(Boolean).join('，'),
      allowCandidates: false,
      referenceNotice: propReferenceNotice(prop),
    })
    if (!options) return
    setGenerating(prop.id)
    try {
      const r = await fetch('/api/ai/generate-prop-sheet', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ propId: prop.id, prompt: options.prompt, quality: options.quality, count: 1 }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error([d.error, d.fix && `修复路径：${d.fix}`].filter(Boolean).join('；') || '生成失败 (HTTP ' + r.status + ')')
      setStale((old) => ({ ...old, [prop.id]: false }))
      toast({ title: '道具设定图已生成' })
      await onRefresh?.()
    } catch (e) {
      toast({ title: '道具设定图生成失败', description: repairText(e), variant: 'destructive' })
    } finally { setGenerating(null) }
  }

  const done = propList.filter((p) => p.sheetImageUrl || p.imageUrl).length

  return (
    <motion.div variants={panelVariants} initial="initial" animate="animate" exit="exit" className="flex h-full min-w-0 flex-col overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
        <div>
          <h2 className="text-base font-semibold">道具 <span className="text-muted-foreground">{propList.length}</span></h2>
          <p className="text-xs text-muted-foreground">道具设定图、参考图与圣经锚点</p>
        </div>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-4 p-4">
          <div className="flex items-center gap-3">
            <Progress value={propList.length ? (done / propList.length) * 100 : 0} className="h-2 flex-1" />
            <span className="text-xs text-muted-foreground">{done}/{propList.length} 已完成</span>
          </div>
          {propList.length === 0 && (
            <p className="py-8 text-center text-xs text-muted-foreground">暂无道具，先在「角色场景」提取或新增道具</p>
          )}
          <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {propList.map((prop) => {
              const bd = bibleDraft(prop)
              const draftBible = bibleFromDraft(bd)
              const assessment = assessPropBible(draftBible)
              const established = hasBible(prop)
              const dirty = JSON.stringify(draftBible) !== JSON.stringify(bibleOf(prop))
              const sheetUrl = prop.sheetImageUrl || prop.imageUrl || null
              const isGenerating = generating === prop.id
              const uploading = uploadingField === 'prop-reference-' + prop.id
              const compiled = compileOpen[prop.id]
                ? compilePropSheetPrompt({ name: prop.name, bible: draftBible, colorScript: parseColorScript(null), projectStyle: '' })
                : null
              return (
                <Card key={prop.id} className="overflow-hidden border-border/60">
                  <CardContent className="space-y-3 p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Package className="size-4 text-primary" />
                      <span className="truncate font-semibold">{prop.name}</span>
                      {prop.category && prop.category !== 'other' && (
                        <Badge variant="outline" className="text-[10px]">{prop.category}</Badge>
                      )}
                      <Badge
                        variant={assessment.ready ? 'default' : 'outline'}
                        title={assessment.missing.length
                          ? `圣经缺少：${assessment.missing.map((f) => PROP_BIBLE_FIELD_LABELS[f as BibleFieldKey] || f).join('、')}`
                          : '圣经已达生成门槛'}
                        className="ml-auto text-[10px]"
                      >
                        圣经 {Math.round(assessment.score)}%{assessment.ready ? ' · 就绪' : ''}
                        {(prop.bibleVersion ?? 0) > 0 ? ` · v${prop.bibleVersion}` : ''}
                      </Badge>
                      <Badge variant="secondary" className="text-[10px]">{prop.styleLock ? '风格已锁定' : '待设定'}</Badge>
                    </div>

                    <div>
                      <p className="mb-1 text-[11px] font-medium text-muted-foreground">道具设定图</p>
                      {isGenerating ? (
                        <div className="flex aspect-[16/10] items-center justify-center rounded-lg border border-dashed bg-muted/40">
                          <Loader2 className="size-7 animate-spin text-primary" />
                        </div>
                      ) : sheetUrl ? (
                        <button
                          type="button"
                          className="relative block aspect-[16/10] w-full overflow-hidden rounded-lg border"
                          onClick={() => setPreview({ url: sheetUrl, label: prop.name + ' · 道具设定图' })}
                        >
                          <img src={sheetUrl} alt={prop.name} className="size-full object-cover" />
                          {!prop.sheetImageUrl && prop.imageUrl && (
                            <Badge variant="secondary" className="absolute bottom-2 left-2 text-[10px]">存量图</Badge>
                          )}
                          {stale[prop.id] && (
                            <Badge className="absolute bottom-2 right-2 bg-amber-500 text-white">圣经已更新，建议重新生成</Badge>
                          )}
                        </button>
                      ) : (
                        <div className="flex aspect-[16/10] flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-muted/40 text-xs text-muted-foreground">
                          <ImageIcon className="size-8 text-muted-foreground/40" />
                          <span>暂无设定图，点下方按钮生成</span>
                        </div>
                      )}
                    </div>

                    <div className="rounded-lg border border-border/60">
                      <button
                        type="button"
                        className="flex w-full items-center gap-1.5 px-2.5 py-2 text-left text-xs font-medium"
                        onClick={() => setBibleOpen((old) => ({ ...old, [prop.id]: !old[prop.id] }))}
                      >
                        <BookOpen className="size-3.5 text-primary" />道具圣经
                        <span className="text-[10px] font-normal text-muted-foreground">
                          {established ? `完整度 ${Math.round(assessment.score)}%` : '尚未建立'}
                        </span>
                        {dirty && <Badge variant="outline" className="text-[10px]">未保存</Badge>}
                        <ChevronDown className={'ml-auto size-3.5 transition-transform ' + (bibleOpen[prop.id] ? 'rotate-180' : '')} />
                      </button>
                      {!established && !bibleOpen[prop.id] && (
                        <div className="space-y-2 px-2.5 pb-2.5">
                          <p className="text-[11px] text-muted-foreground">
                            还没有结构化圣经，材质、颜色与标志细节只能靠旧描述。一键补全会基于现有描述生成各字段，补全后可逐项修改。
                          </p>
                          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => void completeBible(prop)} disabled={completing === prop.id || aiLoading}>
                            {completing === prop.id ? <Loader2 className="size-3 animate-spin" /> : <Wand2 className="size-3" />}
                            {completing === prop.id ? '补全中…' : '一键补全圣经'}
                          </Button>
                        </div>
                      )}
                      {bibleOpen[prop.id] && (
                        <div className="space-y-2 border-t px-2.5 py-2.5">
                          {PROP_BIBLE_FIELDS.map((f) => (
                            <div key={f}>
                              <label className="mb-0.5 block text-[11px] font-medium text-muted-foreground">
                                {PROP_BIBLE_FIELD_LABELS[f]}
                              </label>
                              <textarea
                                rows={2}
                                className="w-full rounded-md border bg-background p-1.5 text-xs"
                                placeholder={FIELD_PLACEHOLDERS[f]}
                                value={bd[f]}
                                onChange={(e) => setBibleField(prop, f, e.target.value)}
                              />
                            </div>
                          ))}
                          {assessment.missing.length > 0 ? (
                            <p className="text-[11px] text-amber-600">
                              完整度 {Math.round(assessment.score)}%，还缺：{assessment.missing.map((f) => PROP_BIBLE_FIELD_LABELS[f as BibleFieldKey] || f).join('、')}
                            </p>
                          ) : (
                            <p className="text-[11px] text-emerald-600">完整度 {Math.round(assessment.score)}%，已达生成门槛。</p>
                          )}
                          <div className="flex flex-wrap gap-1.5">
                            <Button size="sm" className="h-7 text-xs" onClick={() => void saveBible(prop)} disabled={savingBible === prop.id || !dirty}>
                              {savingBible === prop.id ? <Loader2 className="size-3 animate-spin" /> : <Save className="size-3" />}
                              {savingBible === prop.id ? '保存中…' : '保存圣经'}
                            </Button>
                            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => void completeBible(prop)} disabled={completing === prop.id || aiLoading}>
                              {completing === prop.id ? <Loader2 className="size-3 animate-spin" /> : <Wand2 className="size-3" />}
                              {completing === prop.id ? '补全中…' : '一键补全圣经'}
                            </Button>
                            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setCompileOpen((old) => ({ ...old, [prop.id]: !old[prop.id] }))}>
                              <Eye className="size-3" />编译预览
                            </Button>
                          </div>
                          {compiled && (
                            <div className="space-y-1.5 rounded-md bg-muted/40 p-2 text-[11px]">
                              <p className="font-medium">
                                分层覆盖率 {Math.round(compiled.coverage)}%{compiled.ready ? ' · 就绪' : ' · 未就绪'}
                                {compiled.missingLayers.length > 0 && (
                                  <span className="font-normal text-amber-600">
                                    {' · 缺失层：'}{compiled.missingLayers.map((k) => compiled.layers.find((l) => l.key === k)?.label || k).join('、')}
                                  </span>
                                )}
                              </p>
                              <ul className="space-y-1">
                                {compiled.layers.map((layer) => (
                                  <li key={layer.key} className={layer.present ? '' : 'text-muted-foreground'}>
                                    <span className="font-medium">{layer.label}</span>
                                    {layer.present ? `：${layer.text}` : '：缺失'}
                                  </li>
                                ))}
                              </ul>
                              {compiled.fix && <p className="text-amber-600">修复路径：{compiled.fix}</p>}
                              <p className="text-muted-foreground">预览基于当前编辑内容；生成时服务端还会注入项目风格与色彩脚本。</p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="mb-1 flex items-center gap-1.5">
                        <p className="text-[11px] font-medium text-muted-foreground">参考图</p>
                        {prop.lockedReferenceImage && (
                          <Badge variant={prop.styleLock ? 'default' : 'outline'} className="text-[10px]">
                            {prop.styleLock ? '已锁定 · 生成作参考输入' : '未锁定 · 不参与生成'}
                          </Badge>
                        )}
                        {prop.lockedReferenceImage && (
                          <Button size="sm" variant="ghost" className="ml-auto h-6 px-1.5 text-[10px]" onClick={() => void toggleReferenceLock(prop)} disabled={lockingRef === prop.id}>
                            {lockingRef === prop.id
                              ? <Loader2 className="mr-1 size-3 animate-spin" />
                              : prop.styleLock ? <LockOpen className="mr-1 size-3" /> : <Lock className="mr-1 size-3" />}
                            {prop.styleLock ? '解锁' : '锁定'}
                          </Button>
                        )}
                      </div>
                      {prop.lockedReferenceImage ? (
                        <div className="relative">
                          <button type="button" className="block w-full" onClick={() => setPreview({ url: prop.lockedReferenceImage!, label: prop.name + ' · 参考图' })}>
                            <img src={prop.lockedReferenceImage} alt="" className="h-24 w-full rounded-md border object-cover" />
                          </button>
                          <Button size="sm" variant="secondary" className="absolute bottom-1 right-1 h-6 text-[10px]" onClick={() => document.getElementById('prop-ref-' + prop.id)?.click()}>
                            <Upload className="mr-1 size-3" />替换
                          </Button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="flex h-20 w-full items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground"
                          onClick={() => document.getElementById('prop-ref-' + prop.id)?.click()}
                        >
                          {uploading ? <Loader2 className="size-4 animate-spin" /> : <><Upload className="mr-1 size-3.5" />上传参考图（上传即锁定）</>}
                        </button>
                      )}
                      <input
                        id={'prop-ref-' + prop.id}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0]
                          if (file) void handleUpload(file, { propId: prop.id, fieldType: 'lockedReferenceImage' }, 'prop-reference-' + prop.id)
                          e.target.value = ''
                        }}
                      />
                    </div>

                    {prop.description && (
                      <p className="text-xs leading-relaxed text-muted-foreground">{prop.description}</p>
                    )}
                    <Button className="w-full" onClick={() => void generateSheet(prop)} disabled={isGenerating || aiLoading}>
                      {isGenerating ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
                      {sheetUrl ? '重新生成道具设定图' : '生成道具设定图'}
                    </Button>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </div>
      </ScrollArea>
      <Dialog open={!!preview} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent className="max-w-5xl">
          <DialogTitle>{preview?.label}</DialogTitle>
          {preview && <img src={preview.url} alt={preview.label} className="max-h-[80vh] w-full object-contain" />}
        </DialogContent>
      </Dialog>
    </motion.div>
  )
}
