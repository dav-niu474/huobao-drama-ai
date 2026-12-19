'use client'
import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { AlertTriangle, Archive, BookOpen, ChevronDown, ExternalLink, Eye, History, Layers, Loader2, Lock, LockOpen, Plus, Save, Sparkles, Upload, UserCircle, Wand2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Progress } from '@/components/ui/progress'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { BatchProgressControls } from './batch-progress-controls'
import { panelVariants } from './helpers'
import { requestImageGenerationOptions } from '@/components/image-cost-confirm'
import { useToast } from '@/hooks/use-toast'
import type { CharImagesPanelProps } from './types'
import { assessCharacterAnchor } from '@/lib/image-generation'
import { referenceLockNotice } from '@/lib/reference-lock'
import { resolveCharacterCardImages } from '@/lib/character-card-images'
import {
  assessCharacterBible,
  characterDistinctiveness,
  compileCharacterSheetPrompt,
  parseCharacterBible,
  parseColorScript,
  type CharacterBible,
} from '@/lib/asset-bible'

type Version = { id?: string; imageUrl?: string; previewUrl?: string; isSelected?: boolean; purpose?: string }
type Asset = { id: string; name: string; thumbnail?: string | null; description?: string | null }
type Char = CharImagesPanelProps['characters'][number]

const errText = (e: unknown) => e instanceof Error ? e.message : typeof e === 'string' ? e : e && typeof e === 'object' && 'error' in e ? String((e as { error?: unknown }).error) : String(e)
const repairText = (e: unknown) => {
  const message = errText(e)
  if (/修复路径/.test(message)) return message
  if (/额度|quota|余额|credit|limit/i.test(message)) return `${message}。修复路径：检查额度或切换可用供应商后重试。`
  if (/参数|parameter|param|尺寸|ratio|model/i.test(message)) return `${message}。修复路径：检查模型、尺寸和质量参数后重试。`
  if (/描述|appearance|外貌|圣经|bible/i.test(message)) return `${message}。修复路径：补全圣经字段（面部、发型、服装、锚点词）后再生成。`
  return `${message}。修复路径：依次检查额度、参数和角色描述后再重试。`
}
const roleText = (role: string) => ({ protagonist: '主角', antagonist: '反派', supporting: '配角' }[role] || role || '角色')
const pct = (v: number) => Math.round(v <= 1 ? v * 100 : v)

const BIBLE_FIELDS = [
  { key: 'identity', label: '身份定位', placeholder: '如：28岁女侦探，冷静克制' },
  { key: 'face', label: '面部特征', placeholder: '脸型、五官、标志痣/疤痕' },
  { key: 'hair', label: '发型发色', placeholder: '如：黑色齐肩直发，侧分' },
  { key: 'body', label: '体型体态', placeholder: '身高感、体型、姿态习惯' },
  { key: 'wardrobe', label: '标志服装', placeholder: '固定服装款式与颜色' },
  { key: 'materials', label: '材质纹理', placeholder: '如：哑光皮革、粗针织' },
  { key: 'palette', label: '专属配色', placeholder: '如：墨绿+米白+金色点缀' },
  { key: 'performance', label: '表情姿态', placeholder: '常用表情与肢体语言' },
  { key: 'taboos', label: '禁忌（避免）', placeholder: '绝不能出现的元素' },
] as const
type BibleFieldKey = typeof BIBLE_FIELDS[number]['key']
const fieldLabel = (key: string) => key === 'anchorWords' ? '锚点词（3-5个）' : key === 'voice' ? '音色' : BIBLE_FIELDS.find((f) => f.key === key)?.label || key

/** 存量无 bible 时返回干净空圣经，不用旧描述拼凑填充。 */
const bibleOf = (char: Char): CharacterBible => parseCharacterBible(char.bible)
const hasBible = (char: Char) => {
  const b = bibleOf(char)
  return (char.bibleVersion ?? 0) > 0 || BIBLE_FIELDS.some((f) => b[f.key]?.trim()) || (b.anchorWords?.length ?? 0) > 0
}
type BibleDraft = Record<BibleFieldKey, string> & { anchorWords: string }
const draftFromBible = (b: CharacterBible): BibleDraft => ({
  ...Object.fromEntries(BIBLE_FIELDS.map((f) => [f.key, b[f.key] || ''])),
  anchorWords: (b.anchorWords || []).join('，'),
} as BibleDraft)
const bibleFromDraft = (base: CharacterBible, d: BibleDraft): CharacterBible => ({
  ...base,
  ...Object.fromEntries(BIBLE_FIELDS.map((f) => [f.key, d[f.key].trim()])),
  anchorWords: d.anchorWords.split(/[,，、]/).map((w) => w.trim()).filter(Boolean),
})

export function CharImagesPanel(props: CharImagesPanelProps) {
  const { characters, dramaId, episodeId, aiLoading, generatingCharImg, batchProgress, uploadingField, handleGenerateAllCharImages, handleUpload, onRefresh } = props
  const { toast } = useToast()
  const [preview, setPreview] = useState<{ url: string; label: string } | null>(null)
  const [sheetGenerating, setSheetGenerating] = useState<string | null>(null)
  const [headshotGenerating, setHeadshotGenerating] = useState<string | null>(null)
  const [legacyOpen, setLegacyOpen] = useState<Record<string, boolean>>({})
  const [history, setHistory] = useState<Record<string, Version[]>>({})
  const [historyOpen, setHistoryOpen] = useState<Record<string, boolean>>({})
  const [stale, setStale] = useState<Record<string, boolean>>({})
  const [warnings, setWarnings] = useState<Record<string, string[]>>({})
  const [drafts, setDrafts] = useState<Record<string, { appearance: string; voiceStyle: string }>>({})
  const [saving, setSaving] = useState<string | null>(null)
  const [assetsOpen, setAssetsOpen] = useState(false)
  const [assets, setAssets] = useState<Asset[]>([])
  const [newOpen, setNewOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newAppearance, setNewAppearance] = useState('')
  const [bibleOpen, setBibleOpen] = useState<Record<string, boolean>>({})
  const [compileOpen, setCompileOpen] = useState<Record<string, boolean>>({})
  const [bibleDrafts, setBibleDrafts] = useState<Record<string, BibleDraft>>({})
  const [savingBible, setSavingBible] = useState<string | null>(null)
  const [completing, setCompleting] = useState<string | null>(null)
  const [lockingRef, setLockingRef] = useState<string | null>(null)

  const draft = (char: Char) => drafts[char.id] || { appearance: [char.appearance, char.personality].filter(Boolean).join('，'), voiceStyle: char.voiceStyle || '' }
  const setDraft = (char: Char, key: 'appearance' | 'voiceStyle', value: string) => setDrafts((old) => ({ ...old, [char.id]: { ...draft(char), [key]: value } }))
  const bibleDraft = (char: Char): BibleDraft => bibleDrafts[char.id] || draftFromBible(bibleOf(char))
  const setBibleField = (char: Char, key: BibleFieldKey | 'anchorWords', value: string) =>
    setBibleDrafts((old) => ({ ...old, [char.id]: { ...bibleDraft(char), [key]: value } }))
  const clearBibleDraft = (id: string) => setBibleDrafts((old) => { const next = { ...old }; delete next[id]; return next })
  const refresh = async () => { await onRefresh?.() }

  const distinctWarnings = useMemo(
    () => characterDistinctiveness(characters.filter(hasBible).map((c) => ({ id: c.id, name: c.name, bible: bibleOf(c) }))),
    [characters],
  )

  const saveCharacter = async (char: Char) => {
    if (!dramaId) return
    setSaving(char.id)
    try {
      const r = await fetch('/api/dramas/' + dramaId + '/characters', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ characterId: char.id, appearance: draft(char).appearance, voiceStyle: draft(char).voiceStyle }) })
      const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || '保存失败 (HTTP ' + r.status + ')')
      setStale((old) => ({ ...old, [char.id]: Boolean(char.sheetImageUrl || char.imageUrl) })); toast({ title: '角色设定已保存' }); await refresh()
    } catch (e) { toast({ title: '保存角色设定失败', description: errText(e), variant: 'destructive' }) } finally { setSaving(null) }
  }
  const saveBible = async (char: Char) => {
    if (!dramaId) return
    setSavingBible(char.id)
    try {
      const bible = bibleFromDraft(bibleOf(char), bibleDraft(char))
      const r = await fetch('/api/dramas/' + dramaId + '/characters', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ characterId: char.id, bible }) })
      const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error([d.error, d.fix && `修复路径：${d.fix}`].filter(Boolean).join('；') || '保存圣经失败 (HTTP ' + r.status + ')')
      clearBibleDraft(char.id)
      if (char.sheetImageUrl) setStale((old) => ({ ...old, [char.id]: true }))
      toast({ title: '角色圣经已保存', description: '下游生成将引用新版圣经，已有设定图建议重新生成。' }); await refresh()
    } catch (e) { toast({ title: '保存角色圣经失败', description: repairText(e), variant: 'destructive' }) } finally { setSavingBible(null) }
  }
  const completeBible = async (char: Char) => {
    setCompleting(char.id)
    try {
      const r = await fetch('/api/ai/complete-bible', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'character', id: char.id }) })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error([d.error, d.fix && `修复路径：${d.fix}`].filter(Boolean).join('；') || '补全圣经失败 (HTTP ' + r.status + ')')
      clearBibleDraft(char.id)
      setBibleOpen((old) => ({ ...old, [char.id]: true }))
      if (char.sheetImageUrl) setStale((old) => ({ ...old, [char.id]: true }))
      const score = d.assessment?.score
      toast({ title: '角色圣经已补全', description: typeof score === 'number' ? `完整度 ${Math.round(score)}%，请核对字段后生成设定图。` : '请核对字段后生成设定图。' })
      await refresh()
    } catch (e) { toast({ title: '一键补全圣经失败', description: repairText(e), variant: 'destructive' }) } finally { setCompleting(null) }
  }
  const generateSheet = async (char: Char) => {
    const options = await requestImageGenerationOptions({ label: '生成「' + char.name + '」角色设定图', dramaId, episodeId, initialPrompt: [char.name, draft(char).appearance, draft(char).voiceStyle].filter(Boolean).join('，'), allowCandidates: true, defaultQuality: 'high', referenceNotice: referenceLockNotice(char) })
    if (!options) return
    setSheetGenerating(char.id)
    try {
      const r = await fetch('/api/ai/generate-character-sheet', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ characterId: char.id, prompt: options.prompt, quality: options.quality, count: options.count }) })
      const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error([d.error, d.fix].filter(Boolean).join('；') || '生成失败 (HTTP ' + r.status + ')')
      if (Array.isArray(d.qualityWarnings)) setWarnings((old) => ({ ...old, [char.id]: d.qualityWarnings }))
      setStale((old) => ({ ...old, [char.id]: false })); toast({ title: '角色设定图已生成' }); await refresh()
    } catch (e) { toast({ title: '角色设定图生成失败', description: repairText(e), variant: 'destructive' }) } finally { setSheetGenerating(null) }
  }
  const generateHeadshot = async (char: Char) => {
    const options = await requestImageGenerationOptions({ label: '生成「' + char.name + '」高清头像（可选，额外 1 张）', dramaId, episodeId, initialPrompt: [char.name, draft(char).appearance].filter(Boolean).join('，'), allowCandidates: false, defaultQuality: 'high', referenceNotice: referenceLockNotice(char) }); if (!options) return
    setHeadshotGenerating(char.id); try { const r = await fetch('/api/ai/generate-character-image', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ characterId: char.id, prompt: options.prompt, quality: 'high', purpose: 'hd_headshot' }) }); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || '高清头像生成失败'); if (d.imageUrl) setPreview({ url: d.imageUrl, label: char.name + ' · 高清头像' }); toast({ title: '高清头像已生成' }); await refresh() } catch (e) { toast({ title: '高清头像生成失败', description: repairText(e), variant: 'destructive' }) } finally { setHeadshotGenerating(null) }
  }
  const toggleReferenceLock = async (char: Char) => {
    setLockingRef(char.id)
    try {
      const r = await fetch('/api/ai/lock-character-style', { method: char.styleLock ? 'DELETE' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ characterId: char.id }) })
      const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || '操作失败 (HTTP ' + r.status + ')')
      toast({ title: char.styleLock ? '参考图已解锁' : '参考图已锁定', description: char.styleLock ? '生成不再以参考图作输入，参考图保留可重新锁定' : '后续生成将以参考图作参考输入' })
      await refresh()
    } catch (e) { toast({ title: '参考图锁定操作失败', description: errText(e), variant: 'destructive' }) } finally { setLockingRef(null) }
  }
  const loadHistory = async (id: string) => { try { const r = await fetch('/api/characters/' + id + '/image-versions'); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || '加载历史失败'); setHistory((old) => ({ ...old, [id]: d.versions || [] })) } catch (e) { toast({ title: '加载历史失败', description: errText(e), variant: 'destructive' }) } }
  const saveAsset = async (char: Char) => { try { const r = await fetch('/api/assets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: char.name, category: 'character', sourceType: 'character', sourceId: char.id }) }); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || '保存资产失败'); toast({ title: '已存入资产库' }) } catch (e) { toast({ title: '存入资产库失败', description: errText(e), variant: 'destructive' }) } }
  const openAssets = async () => { setAssetsOpen(true); try { const r = await fetch('/api/assets?category=character&limit=100'); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || '加载资产库失败'); setAssets(d.assets || []) } catch (e) { toast({ title: '加载资产库失败', description: errText(e), variant: 'destructive' }) } }
  const applyAsset = async (asset: Asset) => { if (!dramaId) return; try { const r = await fetch('/api/assets/' + asset.id + '/apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dramaId }) }); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || '导入失败'); toast({ title: '已导入角色「' + asset.name + '」' }); setAssetsOpen(false); await refresh() } catch (e) { toast({ title: '导入资产失败', description: errText(e), variant: 'destructive' }) } }
  const createCharacter = async () => { if (!dramaId || !newName.trim()) return; try { const r = await fetch('/api/dramas/' + dramaId + '/characters', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: newName.trim(), appearance: newAppearance }) }); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || '创建失败'); toast({ title: '角色已新增' }); setNewOpen(false); setNewName(''); setNewAppearance(''); await refresh() } catch (e) { toast({ title: '新增角色失败', description: errText(e), variant: 'destructive' }) } }

  const done = characters.filter((c) => c.sheetImageUrl).length
  return <motion.div variants={panelVariants} initial="initial" animate="animate" exit="exit" className="flex h-full min-w-0 flex-col overflow-hidden">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3"><div><h2 className="text-base font-semibold">角色 <span className="text-muted-foreground">{characters.length}</span></h2><p className="text-xs text-muted-foreground">角色设定图、参考图与声音设定</p></div><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => void openAssets()}><Archive className="size-3.5" />从资产库导入</Button><Button size="sm" variant="outline" onClick={() => setNewOpen(true)}><Plus className="size-3.5" />新增角色</Button>{characters.some((c) => !c.sheetImageUrl) && <Button size="sm" onClick={() => handleGenerateAllCharImages ? void handleGenerateAllCharImages() : characters.filter((c) => !c.sheetImageUrl).forEach((c) => void generateSheet(c))}><Sparkles className="size-3.5" />批量生成</Button>}</div></div>
    <ScrollArea className="min-h-0 flex-1"><div className="space-y-4 p-4">
      <div className="flex items-center gap-3"><Progress value={characters.length ? done / characters.length * 100 : 0} className="h-2 flex-1" /><span className="text-xs text-muted-foreground">{done}/{characters.length} 已完成</span>{batchProgress && <BatchProgressControls progress={batchProgress} />}</div>
      {distinctWarnings.length > 0 && <div className="rounded-lg border border-amber-300/60 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
        <p className="mb-1 flex items-center gap-1.5 font-medium"><AlertTriangle className="size-3.5" />区分度撞型预警（{distinctWarnings.length}）</p>
        <ul className="space-y-1">{distinctWarnings.map((w, i) => <li key={i}>「{w.aName}」与「{w.bName}」共享：{w.shared.join('、')}。{w.suggestion}</li>)}</ul>
      </div>}
      <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {characters.map((char) => {
        const d = draft(char)
        const anchorAssessment = assessCharacterAnchor({ ...char, appearance: d.appearance, voiceStyle: d.voiceStyle })
        const generating = sheetGenerating === char.id || generatingCharImg === char.id
        const { hero, legacy } = resolveCharacterCardImages(char)
        const bd = bibleDraft(char)
        const draftBible = bibleFromDraft(bibleOf(char), bd)
        const assessment = assessCharacterBible(draftBible)
        const established = hasBible(char)
        const dirty = JSON.stringify(draftBible) !== JSON.stringify(bibleOf(char))
        const compiled = compileOpen[char.id]
          ? compileCharacterSheetPrompt({ name: char.name, bible: draftBible, colorScript: parseColorScript(null), projectStyle: '' })
          : null
        return <Card key={char.id} className="overflow-hidden border-border/60"><CardContent className="space-y-3 p-3">
        <div className="flex flex-wrap items-center gap-2"><UserCircle className="size-4 text-primary" /><span className="truncate font-semibold">{char.name}</span><Badge variant="secondary" className="text-[10px]">{roleText(char.role)}</Badge><Badge variant={assessment.ready ? 'default' : 'outline'} title={assessment.missing.length ? `圣经缺少：${assessment.missing.map(fieldLabel).join('、')}` : '圣经已达生成门槛'} className="text-[10px]">圣经 {Math.round(assessment.score)}%{assessment.ready ? ' · 就绪' : ''}{(char.bibleVersion ?? 0) > 0 ? ` · v${char.bibleVersion}` : ''}</Badge><Badge variant={anchorAssessment.ready ? 'default' : 'outline'} title={anchorAssessment.missing.length ? `缺少：${anchorAssessment.missing.join('、')}` : '四项锚点已齐'} className="text-[10px]">{anchorAssessment.ready ? '锚点完整' : `锚点缺${anchorAssessment.missing.length}项`}</Badge><Button size="icon" variant="ghost" className="ml-auto size-7" title="存入资产库" onClick={() => void saveAsset(char)}><Archive className="size-3.5" /></Button><Button size="icon" variant="ghost" className="size-7" title="历史版本" onClick={() => { const open = !historyOpen[char.id]; setHistoryOpen((old) => ({ ...old, [char.id]: open })); if (open) void loadHistory(char.id) }}><History className="size-3.5" /></Button></div>
        <div><p className="mb-1 text-[11px] font-medium text-muted-foreground">角色设定图</p>{generating ? <div className="flex aspect-[16/10] items-center justify-center rounded-lg border border-dashed bg-muted/40"><Loader2 className="size-7 animate-spin text-primary" /></div> : hero ? <button type="button" className="relative block aspect-[16/10] w-full overflow-hidden rounded-lg border" onClick={() => setPreview({ url: hero.url, label: char.name + ' · 角色设定图' })}><img src={hero.url} alt={char.name} className="size-full object-cover" />{stale[char.id] && <Badge className="absolute bottom-2 left-2 bg-amber-500 text-white">圣经/描述已更新，建议重新生成</Badge>}</button> : <div className="flex aspect-[16/10] flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-muted/40 text-xs text-muted-foreground"><Layers className="size-8 text-muted-foreground/40" /><span>暂无设定图，点下方按钮生成</span></div>}{generating && <p className="mt-1 text-[10px] text-primary">正在生成设定图…</p>}{warnings[char.id]?.map((w) => <p key={w} className="mt-1 text-[10px] text-amber-600">{w}</p>)}{legacy.length > 0 && <div className="mt-2"><button type="button" className="flex items-center gap-1 text-[11px] text-muted-foreground" onClick={() => setLegacyOpen((old) => ({ ...old, [char.id]: !old[char.id] }))}><ChevronDown className={'size-3 transition-transform ' + (legacyOpen[char.id] ? 'rotate-180' : '')} />存量图片（{legacy.length}）</button>{legacyOpen[char.id] && <div className="mt-1.5 grid grid-cols-4 gap-1.5">{legacy.map((view) => <button key={view.label} type="button" className="relative block aspect-[3/4] overflow-hidden rounded-md border" onClick={() => setPreview({ url: view.url, label: char.name + ' · ' + view.label })}><img src={view.url} alt={char.name + view.label} className="size-full object-cover" /><span className="absolute bottom-1 left-1 rounded bg-black/55 px-1 text-[10px] text-white">{view.label}</span></button>)}</div>}</div>}</div>

        <div className="rounded-lg border border-border/60">
          <button type="button" className="flex w-full items-center gap-1.5 px-2.5 py-2 text-left text-xs font-medium" onClick={() => setBibleOpen((old) => ({ ...old, [char.id]: !old[char.id] }))}>
            <BookOpen className="size-3.5 text-primary" />角色圣经
            <span className="text-[10px] font-normal text-muted-foreground">{established ? `完整度 ${Math.round(assessment.score)}%` : '尚未建立'}</span>
            {dirty && <Badge variant="outline" className="text-[10px]">未保存</Badge>}
            <ChevronDown className={'ml-auto size-3.5 transition-transform ' + (bibleOpen[char.id] ? 'rotate-180' : '')} />
          </button>
          {!established && !bibleOpen[char.id] && <div className="space-y-2 px-2.5 pb-2.5">
            <p className="text-[11px] text-muted-foreground">还没有结构化圣经，下游一致性只能靠旧描述。一键补全会基于现有描述生成面部、发型、服装与锚点词，补全后可逐项修改。</p>
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => void completeBible(char)} disabled={completing === char.id || aiLoading}>{completing === char.id ? <Loader2 className="size-3 animate-spin" /> : <Wand2 className="size-3" />}{completing === char.id ? '补全中…' : '一键补全圣经'}</Button>
          </div>}
          {bibleOpen[char.id] && <div className="space-y-2 border-t px-2.5 py-2.5">
            {BIBLE_FIELDS.map((f) => <div key={f.key}>
              <label className="mb-0.5 block text-[11px] font-medium text-muted-foreground">{f.label}</label>
              <textarea rows={2} className="w-full rounded-md border bg-background p-1.5 text-xs" placeholder={f.placeholder} value={bd[f.key]} onChange={(e) => setBibleField(char, f.key, e.target.value)} />
            </div>)}
            <div>
              <label className="mb-0.5 block text-[11px] font-medium text-muted-foreground">锚点词（3-5个，逗号分隔）<span className="ml-1 font-normal">当前 {draftBible.anchorWords.length} 个</span></label>
              <input className="h-8 w-full rounded-md border bg-background px-2 text-xs" placeholder="如：银框眼镜，墨绿风衣，左眉小痣" value={bd.anchorWords} onChange={(e) => setBibleField(char, 'anchorWords', e.target.value)} />
            </div>
            {assessment.missing.length > 0
              ? <p className="text-[11px] text-amber-600">完整度 {Math.round(assessment.score)}%，还缺：{assessment.missing.map(fieldLabel).join('、')}</p>
              : <p className="text-[11px] text-emerald-600">完整度 {Math.round(assessment.score)}%，已达生成门槛。</p>}
            <div className="flex flex-wrap gap-1.5">
              <Button size="sm" className="h-7 text-xs" onClick={() => void saveBible(char)} disabled={savingBible === char.id || !dirty}>{savingBible === char.id ? <Loader2 className="size-3 animate-spin" /> : <Save className="size-3" />}{savingBible === char.id ? '保存中…' : '保存圣经'}</Button>
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => void completeBible(char)} disabled={completing === char.id || aiLoading}>{completing === char.id ? <Loader2 className="size-3 animate-spin" /> : <Wand2 className="size-3" />}{completing === char.id ? '补全中…' : '一键补全圣经'}</Button>
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setCompileOpen((old) => ({ ...old, [char.id]: !old[char.id] }))}><Eye className="size-3" />编译预览</Button>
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

        <div><div className="mb-1 flex items-center gap-1.5"><p className="text-[11px] font-medium text-muted-foreground">参考图</p>{char.lockedReferenceImage && <Badge variant={char.styleLock ? 'default' : 'outline'} className="text-[10px]">{char.styleLock ? '已锁定 · 生成作参考输入' : '未锁定 · 不参与生成'}</Badge>}{char.lockedReferenceImage && <Button size="sm" variant="ghost" className="ml-auto h-6 px-1.5 text-[10px]" onClick={() => void toggleReferenceLock(char)} disabled={lockingRef === char.id}>{lockingRef === char.id ? <Loader2 className="mr-1 size-3 animate-spin" /> : char.styleLock ? <LockOpen className="mr-1 size-3" /> : <Lock className="mr-1 size-3" />}{char.styleLock ? '解锁' : '锁定'}</Button>}</div>{char.lockedReferenceImage ? <div className="relative"><button type="button" className="block w-full" onClick={() => setPreview({ url: char.lockedReferenceImage!, label: char.name + ' · 参考图' })}><img src={char.lockedReferenceImage} alt="" className="h-24 w-full rounded-md border object-cover" /></button><Button size="sm" variant="secondary" className="absolute bottom-1 right-1 h-6 text-[10px]" onClick={() => document.getElementById('char-ref-' + char.id)?.click()}><Upload className="mr-1 size-3" />替换</Button></div> : <button type="button" className="flex h-20 w-full items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground" onClick={() => document.getElementById('char-ref-' + char.id)?.click()}><Upload className="mr-1 size-3.5" />上传参考图（上传即锁定）</button>}<input id={'char-ref-' + char.id} type="file" accept="image/*" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) void handleUpload(file, { characterId: char.id, fieldType: 'lockedReferenceImage' }, 'char-reference-' + char.id); e.target.value = '' }} /></div>
        <div><label className="mb-1 block text-[11px] font-medium text-muted-foreground">角色描述</label><textarea className="min-h-20 w-full rounded-md border bg-background p-2 text-xs" value={d.appearance} onChange={(e) => { setDraft(char, 'appearance', e.target.value); if (char.sheetImageUrl || char.imageUrl) setStale((old) => ({ ...old, [char.id]: true })) }} /><label className="mb-1 mt-2 block text-[11px] font-medium text-muted-foreground">音色风格</label><input className="h-8 w-full rounded-md border bg-background px-2 text-xs" value={d.voiceStyle} onChange={(e) => setDraft(char, 'voiceStyle', e.target.value)} /><Button size="sm" variant="outline" className="mt-2 h-7 text-xs" onClick={() => void saveCharacter(char)} disabled={saving === char.id}><Save className="mr-1 size-3" />{saving === char.id ? '保存中…' : '保存设定'}</Button></div>
        <Button className="w-full" onClick={() => void generateSheet(char)} disabled={generating || aiLoading}><Sparkles className="size-3.5" />{char.sheetImageUrl ? '重新生成设定图' : '生成设定图'}</Button><div className="flex flex-wrap gap-1.5"><Button size="sm" variant="outline" className="h-7 text-[10px]" onClick={() => void generateHeadshot(char)} disabled={headshotGenerating === char.id || generating}>{headshotGenerating === char.id ? <Loader2 className="size-3 animate-spin" /> : <UserCircle className="size-3" />}高清头像（可选 +1张）</Button></div>
        {historyOpen[char.id] && <div className="border-t pt-2">{history[char.id]?.length ? <div className="flex gap-2 overflow-x-auto">{history[char.id].map((v, i) => <button key={v.id || i} type="button" className="w-16 shrink-0" onClick={() => v.imageUrl && setPreview({ url: v.imageUrl, label: char.name + ' · 历史' + (i + 1) })}><img src={v.previewUrl || v.imageUrl} alt="" className="aspect-[2/3] w-full rounded border object-cover" /></button>)}</div> : <p className="text-[10px] text-muted-foreground">暂无历史版本</p>}</div>}
      </CardContent></Card> })}
      </div>
    </div></ScrollArea>
    <Dialog open={!!preview} onOpenChange={(open) => !open && setPreview(null)}><DialogContent className="max-w-5xl"><DialogTitle>{preview?.label}</DialogTitle>{preview && <img src={preview.url} alt={preview.label} className="max-h-[80vh] w-full object-contain" />}</DialogContent></Dialog>
    <Dialog open={assetsOpen} onOpenChange={setAssetsOpen}><DialogContent><DialogHeader><DialogTitle>从资产库导入角色</DialogTitle></DialogHeader><div className="max-h-[60vh] space-y-2 overflow-auto">{assets.map((a) => <button key={a.id} type="button" className="flex w-full items-center gap-3 rounded border p-2 text-left" onClick={() => void applyAsset(a)}>{a.thumbnail ? <img src={a.thumbnail} alt="" className="size-12 rounded object-cover" /> : <UserCircle className="size-8" />}<span className="flex-1 truncate text-sm">{a.name}</span><ExternalLink className="size-3.5" /></button>)}</div></DialogContent></Dialog>
    <Dialog open={newOpen} onOpenChange={setNewOpen}><DialogContent><DialogHeader><DialogTitle>新增角色</DialogTitle></DialogHeader><input autoFocus className="h-9 rounded border bg-background px-3 text-sm" placeholder="角色名字" value={newName} onChange={(e) => setNewName(e.target.value)} /><textarea className="min-h-24 rounded border bg-background p-2 text-sm" placeholder="角色描述（可选）" value={newAppearance} onChange={(e) => setNewAppearance(e.target.value)} /><DialogFooter><Button variant="ghost" onClick={() => setNewOpen(false)}>取消</Button><Button onClick={() => void createCharacter()} disabled={!newName.trim()}>创建角色</Button></DialogFooter></DialogContent></Dialog>
  </motion.div>
}
