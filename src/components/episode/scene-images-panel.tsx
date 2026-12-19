'use client'
import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { AlertTriangle, BookOpen, ChevronDown, Clock, Eye, Image as ImageIcon, Loader2, Lock, LockOpen, MapPin, Save, Sparkles, Upload, Wand2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Progress } from '@/components/ui/progress'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { BatchProgressControls } from './batch-progress-controls'
import { panelVariants } from './helpers'
import { requestImageGenerationOptions } from '@/components/image-cost-confirm'
import { referenceLockNotice } from '@/lib/reference-lock'
import { useToast } from '@/hooks/use-toast'
import type { SceneImagesPanelProps } from './types'
import {
  assessSceneBible,
  compileScenePrompt,
  parseColorScript,
  parseSceneBible,
  type SceneBible,
} from '@/lib/asset-bible'

type Scene = SceneImagesPanelProps['scenes'][number]

const errText = (e: unknown) => e instanceof Error ? e.message : typeof e === 'string' ? e : e && typeof e === 'object' && 'error' in e ? String((e as { error?: unknown }).error) : String(e)
const repairText = (e: unknown) => {
  const message = errText(e)
  if (/修复路径/.test(message)) return message
  if (/额度|quota|余额|credit|limit/i.test(message)) return `${message}。修复路径：检查额度或切换可用供应商后重试。`
  if (/参数|parameter|param|尺寸|ratio|model/i.test(message)) return `${message}。修复路径：检查模型、尺寸和质量参数后重试。`
  if (/描述|圣经|bible/i.test(message)) return `${message}。修复路径：补全圣经字段（空间布局、陈设、时间光线）后再生成。`
  return `${message}。修复路径：依次检查额度、参数和场景描述后再重试。`
}
const pct = (v: number) => Math.round(v <= 1 ? v * 100 : v)

const BIBLE_FIELDS = [
  { key: 'space', label: '空间布局', placeholder: '如：狭长巷道，两侧老式骑楼' },
  { key: 'setDressing', label: '陈设道具', placeholder: '固定陈设与标志道具' },
  { key: 'materials', label: '材质纹理', placeholder: '如：青石板、斑驳砖墙' },
  { key: 'timeLight', label: '时间光线', placeholder: '如：黄昏斜光，长影' },
  { key: 'colorTemp', label: '色温', placeholder: '如：暖黄 3200K' },
  { key: 'mood', label: '氛围情绪', placeholder: '如：压抑、怀旧' },
  { key: 'lens', label: '镜头语言', placeholder: '如：广角纵深、低机位' },
  { key: 'taboos', label: '禁忌（避免）', placeholder: '绝不能出现的元素' },
] as const
type BibleFieldKey = typeof BIBLE_FIELDS[number]['key']
const fieldLabel = (key: string) => BIBLE_FIELDS.find((f) => f.key === key)?.label || key

/** 存量无 bible 时返回干净空圣经，不用旧描述拼凑填充。 */
const bibleOf = (scene: Scene): SceneBible => parseSceneBible(scene.bible)
const hasBible = (scene: Scene) => {
  const b = bibleOf(scene)
  return (scene.bibleVersion ?? 0) > 0 || BIBLE_FIELDS.some((f) => b[f.key]?.trim())
}
type BibleDraft = Record<BibleFieldKey, string>
const draftFromBible = (b: SceneBible): BibleDraft =>
  Object.fromEntries(BIBLE_FIELDS.map((f) => [f.key, b[f.key] || ''])) as BibleDraft
const bibleFromDraft = (base: SceneBible, d: BibleDraft): SceneBible => ({
  ...base,
  ...Object.fromEntries(BIBLE_FIELDS.map((f) => [f.key, d[f.key].trim()])),
})

/** 场景区分度：两个已建圣经的场景共享 ≥2 个完全相同的关键字段时预警撞型。 */
function sceneDistinctiveness(scenes: Scene[]) {
  const withBible = scenes.filter(hasBible)
  const warnings: { aName: string; bName: string; shared: string[]; suggestion: string }[] = []
  for (let i = 0; i < withBible.length; i++) {
    for (let j = i + 1; j < withBible.length; j++) {
      const a = bibleOf(withBible[i]); const b = bibleOf(withBible[j])
      const shared = BIBLE_FIELDS
        .filter((f) => f.key !== 'taboos' && a[f.key]?.trim() && a[f.key].trim() === b[f.key]?.trim())
        .map((f) => `${f.label}「${a[f.key].trim()}」`)
      if (shared.length >= 2) warnings.push({
        aName: withBible[i].location, bName: withBible[j].location, shared,
        suggestion: '建议至少拉开空间布局、陈设或色温中的一项，避免观众分不清场景。',
      })
    }
  }
  return warnings
}

export function SceneImagesPanel(props: SceneImagesPanelProps) {
  const { scenes, aiLoading, generatingSceneImg, batchProgress, uploadingField, handleGenerateSceneImage, handleGenerateAllSceneImages, handleUpload, onRefresh } = props
  const { toast } = useToast()
  const [preview, setPreview] = useState<{ url: string; label: string } | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState<string | null>(null)
  const [bibleOpen, setBibleOpen] = useState<Record<string, boolean>>({})
  const [compileOpen, setCompileOpen] = useState<Record<string, boolean>>({})
  const [bibleDrafts, setBibleDrafts] = useState<Record<string, BibleDraft>>({})
  const [savingBible, setSavingBible] = useState<string | null>(null)
  const [completing, setCompleting] = useState<string | null>(null)
  const [stale, setStale] = useState<Record<string, boolean>>({})

  const draft = (scene: Scene) => drafts[scene.id] ?? scene.description
  const bibleDraft = (scene: Scene): BibleDraft => bibleDrafts[scene.id] || draftFromBible(bibleOf(scene))
  const setBibleField = (scene: Scene, key: BibleFieldKey, value: string) =>
    setBibleDrafts((old) => ({ ...old, [scene.id]: { ...bibleDraft(scene), [key]: value } }))
  const clearBibleDraft = (id: string) => setBibleDrafts((old) => { const next = { ...old }; delete next[id]; return next })

  const distinctWarnings = useMemo(() => sceneDistinctiveness(scenes), [scenes])

  const saveDescription = async (scene: Scene) => {
    setSaving(scene.id)
    try {
      const r = await fetch('/api/dramas/' + scene.dramaId + '/scenes', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sceneId: scene.id, description: draft(scene) }) })
      const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || '保存失败 (HTTP ' + r.status + ')')
      toast({ title: '场景描述已保存' }); await onRefresh?.()
    } catch (e) { toast({ title: '保存场景描述失败', description: errText(e), variant: 'destructive' }) } finally { setSaving(null) }
  }
  const saveBible = async (scene: Scene) => {
    setSavingBible(scene.id)
    try {
      const bible = bibleFromDraft(bibleOf(scene), bibleDraft(scene))
      const r = await fetch('/api/dramas/' + scene.dramaId + '/scenes', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sceneId: scene.id, bible }) })
      const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error([d.error, d.fix && `修复路径：${d.fix}`].filter(Boolean).join('；') || '保存圣经失败 (HTTP ' + r.status + ')')
      clearBibleDraft(scene.id)
      if (scene.imageUrl) setStale((old) => ({ ...old, [scene.id]: true }))
      toast({ title: '场景圣经已保存', description: '下游生成将引用新版圣经，已有场景图建议重新生成。' }); await onRefresh?.()
    } catch (e) { toast({ title: '保存场景圣经失败', description: repairText(e), variant: 'destructive' }) } finally { setSavingBible(null) }
  }
  const completeBible = async (scene: Scene) => {
    setCompleting(scene.id)
    try {
      const r = await fetch('/api/ai/complete-bible', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'scene', id: scene.id }) })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error([d.error, d.fix && `修复路径：${d.fix}`].filter(Boolean).join('；') || '补全圣经失败 (HTTP ' + r.status + ')')
      clearBibleDraft(scene.id)
      setBibleOpen((old) => ({ ...old, [scene.id]: true }))
      if (scene.imageUrl) setStale((old) => ({ ...old, [scene.id]: true }))
      const score = d.assessment?.score
      toast({ title: '场景圣经已补全', description: typeof score === 'number' ? `完整度 ${Math.round(score)}%，请核对字段后生成场景图。` : '请核对字段后生成场景图。' })
      await onRefresh?.()
    } catch (e) { toast({ title: '一键补全圣经失败', description: repairText(e), variant: 'destructive' }) } finally { setCompleting(null) }
  }
  const [lockingRef, setLockingRef] = useState<string | null>(null)
  const toggleReferenceLock = async (scene: Scene) => {
    setLockingRef(scene.id)
    try {
      const r = await fetch('/api/ai/lock-scene-style', { method: scene.styleLock ? 'DELETE' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sceneId: scene.id }) })
      const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || '操作失败 (HTTP ' + r.status + ')')
      toast({ title: scene.styleLock ? '参考图已解锁' : '参考图已锁定', description: scene.styleLock ? '生成不再以参考图作输入，参考图保留可重新锁定' : '后续生成将以参考图作参考输入' })
      await onRefresh?.()
    } catch (e) { toast({ title: '参考图锁定操作失败', description: repairText(e), variant: 'destructive' }) } finally { setLockingRef(null) }
  }
  const generate = async (scene: Scene) => {
    const options = await requestImageGenerationOptions({ label: '生成「' + scene.location + '」场景图', initialPrompt: scene.description || scene.prompt || scene.location, allowCandidates: false, referenceNotice: referenceLockNotice(scene) })
    if (!options) return
    try { await (handleGenerateSceneImage as unknown as (id: string, prompt: string, quality: 'standard' | 'high') => Promise<void>)(scene.id, options.prompt, options.quality); setStale((old) => ({ ...old, [scene.id]: false })) } catch (e) { toast({ title: '场景图生成失败', description: repairText(e), variant: 'destructive' }) }
  }
  const done = scenes.filter((s) => s.imageUrl).length
  return <motion.div variants={panelVariants} initial="initial" animate="animate" exit="exit" className="flex h-full min-w-0 flex-col overflow-hidden">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3"><div><h2 className="text-base font-semibold">场景 <span className="text-muted-foreground">{scenes.length}</span></h2><p className="text-xs text-muted-foreground">场景设定图、参考图与氛围描述</p></div><div className="flex items-center gap-2">{scenes.some((s) => !s.imageUrl) && <Button size="sm" onClick={() => handleGenerateAllSceneImages ? void handleGenerateAllSceneImages() : scenes.filter((s) => !s.imageUrl).forEach((s) => void handleGenerateSceneImage(s.id))}><Sparkles className="size-3.5" />批量生成</Button>}</div></div>
    <ScrollArea className="min-h-0 flex-1"><div className="space-y-4 p-4">
      <div className="flex items-center gap-3"><Progress value={scenes.length ? done / scenes.length * 100 : 0} className="h-2 flex-1" /><span className="text-xs text-muted-foreground">{done}/{scenes.length} 已完成</span>{batchProgress && <BatchProgressControls progress={batchProgress} />}</div>
      {distinctWarnings.length > 0 && <div className="rounded-lg border border-amber-300/60 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
        <p className="mb-1 flex items-center gap-1.5 font-medium"><AlertTriangle className="size-3.5" />区分度撞型预警（{distinctWarnings.length}）</p>
        <ul className="space-y-1">{distinctWarnings.map((w, i) => <li key={i}>「{w.aName}」与「{w.bName}」共享：{w.shared.join('、')}。{w.suggestion}</li>)}</ul>
      </div>}
      <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {scenes.map((scene) => {
        const generating = generatingSceneImg === scene.id
        const uploading = uploadingField === 'scene-reference-' + scene.id
        const bd = bibleDraft(scene)
        const draftBible = bibleFromDraft(bibleOf(scene), bd)
        const assessment = assessSceneBible(draftBible)
        const established = hasBible(scene)
        const dirty = JSON.stringify(draftBible) !== JSON.stringify(bibleOf(scene))
        const compiled = compileOpen[scene.id]
          ? compileScenePrompt({ name: scene.location, bible: draftBible, colorScript: parseColorScript(null), projectStyle: '' })
          : null
        return <Card key={scene.id} className="overflow-hidden border-border/60"><CardContent className="space-y-3 p-3">
        <div className="flex flex-wrap items-center gap-2"><MapPin className="size-4 text-primary" /><span className="truncate font-semibold">{scene.location}</span>{scene.timeOfDay && <Badge variant="outline" className="text-[10px]"><Clock className="mr-1 size-2.5" />{scene.timeOfDay}</Badge>}{scene.prompt && <Badge variant="outline" className="text-[10px]">氛围</Badge>}<Badge variant={assessment.ready ? 'default' : 'outline'} title={assessment.missing.length ? `圣经缺少：${assessment.missing.map(fieldLabel).join('、')}` : '圣经已达生成门槛'} className="ml-auto text-[10px]">圣经 {Math.round(assessment.score)}%{assessment.ready ? ' · 就绪' : ''}{(scene.bibleVersion ?? 0) > 0 ? ` · v${scene.bibleVersion}` : ''}</Badge><Badge variant="secondary" className="text-[10px]">{scene.styleLock ? '风格已锁定' : '待设定'}</Badge></div>
        <div><p className="mb-1 text-[11px] font-medium text-muted-foreground">场景设定图</p>{generating ? <div className="flex aspect-[16/10] items-center justify-center rounded-lg border border-dashed bg-muted/40"><Loader2 className="size-7 animate-spin text-primary" /></div> : scene.imageUrl ? <button type="button" className="relative block aspect-[16/10] w-full overflow-hidden rounded-lg border" onClick={() => setPreview({ url: scene.imageUrl!, label: scene.location + ' · 场景设定图' })}><img src={scene.imageUrl} alt={scene.location} className="size-full object-cover" />{stale[scene.id] && <Badge className="absolute bottom-2 left-2 bg-amber-500 text-white">圣经已更新，建议重新生成</Badge>}</button> : <div className="flex aspect-[16/10] flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-muted/40 text-xs text-muted-foreground"><ImageIcon className="size-8 text-muted-foreground/40" /><span>暂无场景图，点下方按钮生成</span></div>}</div>

        <div className="rounded-lg border border-border/60">
          <button type="button" className="flex w-full items-center gap-1.5 px-2.5 py-2 text-left text-xs font-medium" onClick={() => setBibleOpen((old) => ({ ...old, [scene.id]: !old[scene.id] }))}>
            <BookOpen className="size-3.5 text-primary" />场景圣经
            <span className="text-[10px] font-normal text-muted-foreground">{established ? `完整度 ${Math.round(assessment.score)}%` : '尚未建立'}</span>
            {dirty && <Badge variant="outline" className="text-[10px]">未保存</Badge>}
            <ChevronDown className={'ml-auto size-3.5 transition-transform ' + (bibleOpen[scene.id] ? 'rotate-180' : '')} />
          </button>
          {!established && !bibleOpen[scene.id] && <div className="space-y-2 px-2.5 pb-2.5">
            <p className="text-[11px] text-muted-foreground">还没有结构化圣经，空间、陈设与光线只能靠旧描述。一键补全会基于现有描述生成各字段，补全后可逐项修改。</p>
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => void completeBible(scene)} disabled={completing === scene.id || aiLoading}>{completing === scene.id ? <Loader2 className="size-3 animate-spin" /> : <Wand2 className="size-3" />}{completing === scene.id ? '补全中…' : '一键补全圣经'}</Button>
          </div>}
          {bibleOpen[scene.id] && <div className="space-y-2 border-t px-2.5 py-2.5">
            {BIBLE_FIELDS.map((f) => <div key={f.key}>
              <label className="mb-0.5 block text-[11px] font-medium text-muted-foreground">{f.label}</label>
              <textarea rows={2} className="w-full rounded-md border bg-background p-1.5 text-xs" placeholder={f.placeholder} value={bd[f.key]} onChange={(e) => setBibleField(scene, f.key, e.target.value)} />
            </div>)}
            {assessment.missing.length > 0
              ? <p className="text-[11px] text-amber-600">完整度 {Math.round(assessment.score)}%，还缺：{assessment.missing.map(fieldLabel).join('、')}</p>
              : <p className="text-[11px] text-emerald-600">完整度 {Math.round(assessment.score)}%，已达生成门槛。</p>}
            <div className="flex flex-wrap gap-1.5">
              <Button size="sm" className="h-7 text-xs" onClick={() => void saveBible(scene)} disabled={savingBible === scene.id || !dirty}>{savingBible === scene.id ? <Loader2 className="size-3 animate-spin" /> : <Save className="size-3" />}{savingBible === scene.id ? '保存中…' : '保存圣经'}</Button>
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => void completeBible(scene)} disabled={completing === scene.id || aiLoading}>{completing === scene.id ? <Loader2 className="size-3 animate-spin" /> : <Wand2 className="size-3" />}{completing === scene.id ? '补全中…' : '一键补全圣经'}</Button>
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setCompileOpen((old) => ({ ...old, [scene.id]: !old[scene.id] }))}><Eye className="size-3" />编译预览</Button>
            </div>
            {compiled && <div className="space-y-1.5 rounded-md bg-muted/40 p-2 text-[11px]">
              <p className="font-medium">分层覆盖率 {pct(compiled.coverage)}%{compiled.ready ? ' · 就绪' : ' · 未就绪'}{compiled.missingLayers.length > 0 && <span className="font-normal text-amber-600"> · 缺失层：{compiled.missingLayers.map((k) => compiled.layers.find((l) => l.key === k)?.label || k).join('、')}</span>}</p>
              <ul className="space-y-1">{compiled.layers.map((layer) => <li key={layer.key} className={layer.present ? '' : 'text-muted-foreground'}><span className="font-medium">{layer.label}</span>{layer.present ? `：${layer.text}` : '：缺失'}</li>)}</ul>
              {compiled.fix && <p className="text-amber-600">修复路径：{compiled.fix}</p>}
              <details><summary className="cursor-pointer text-muted-foreground">最终提示词</summary><pre className="mt-1 whitespace-pre-wrap break-words">{compiled.prompt}{compiled.negativePrompt ? `\n\n负向：${compiled.negativePrompt}` : ''}</pre></details>
              <p className="text-muted-foreground">预览基于当前编辑内容；生成时服务端还会注入项目风格与色彩脚本。</p>
            </div>}
          </div>}
        </div>

        <div><div className="mb-1 flex items-center gap-1.5"><p className="text-[11px] font-medium text-muted-foreground">参考图</p>{scene.lockedReferenceImage && <Badge variant={scene.styleLock ? 'default' : 'outline'} className="text-[10px]">{scene.styleLock ? '已锁定 · 生成作参考输入' : '未锁定 · 不参与生成'}</Badge>}{scene.lockedReferenceImage && <Button size="sm" variant="ghost" className="ml-auto h-6 px-1.5 text-[10px]" onClick={() => void toggleReferenceLock(scene)} disabled={lockingRef === scene.id}>{lockingRef === scene.id ? <Loader2 className="mr-1 size-3 animate-spin" /> : scene.styleLock ? <LockOpen className="mr-1 size-3" /> : <Lock className="mr-1 size-3" />}{scene.styleLock ? '解锁' : '锁定'}</Button>}</div>{scene.lockedReferenceImage ? <div className="relative"><button type="button" className="block w-full" onClick={() => setPreview({ url: scene.lockedReferenceImage!, label: scene.location + ' · 参考图' })}><img src={scene.lockedReferenceImage} alt="" className="h-24 w-full rounded-md border object-cover" /></button><Button size="sm" variant="secondary" className="absolute bottom-1 right-1 h-6 text-[10px]" onClick={() => document.getElementById('scene-ref-' + scene.id)?.click()}><Upload className="mr-1 size-3" />替换</Button></div> : <button type="button" className="flex h-20 w-full items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground" onClick={() => document.getElementById('scene-ref-' + scene.id)?.click()}>{uploading ? <Loader2 className="size-4 animate-spin" /> : <><Upload className="mr-1 size-3.5" />上传参考图（上传即锁定）</>}</button>}<input id={'scene-ref-' + scene.id} type="file" accept="image/*" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) void handleUpload(file, { sceneId: scene.id, fieldType: 'lockedReferenceImage' }, 'scene-reference-' + scene.id); e.target.value = '' }} /></div>
        <div><label className="mb-1 block text-[11px] font-medium text-muted-foreground">场景描述</label><textarea className="min-h-20 w-full rounded-md border bg-background p-2 text-xs" value={draft(scene)} onChange={(e) => setDrafts((old) => ({ ...old, [scene.id]: e.target.value }))} /><Button size="sm" variant="outline" className="mt-2 h-7 text-xs" onClick={() => void saveDescription(scene)} disabled={saving === scene.id}><Save className="mr-1 size-3" />{saving === scene.id ? '保存中…' : '保存描述'}</Button></div>
        <Button className="w-full" onClick={() => void generate(scene)} disabled={generating || aiLoading}><Sparkles className="size-3.5" />{scene.imageUrl ? '重新生成场景图' : '生成场景图'}</Button>
      </CardContent></Card> })}
      </div>
    </div></ScrollArea><Dialog open={!!preview} onOpenChange={(open) => !open && setPreview(null)}><DialogContent className="max-w-5xl"><DialogTitle>{preview?.label}</DialogTitle>{preview && <img src={preview.url} alt={preview.label} className="max-h-[80vh] w-full object-contain" />}</DialogContent></Dialog>
  </motion.div>
}
