import { useRef } from 'react'
import { AudioLines, Check, Clapperboard, Copy, Film, Image as ImageIcon, Loader2, Upload, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { shotTypeLabel } from '../helpers'
import type { StoryboardPanelProps } from '../types'
import type { Character, Scene, Storyboard } from '@/lib/store'
import { CAMERA_MOVEMENT_LABELS, DARK_SELECT_CLS, DARK_SELECT_CONTENT_CLS, PromptBlock, SHOT_TYPE_OPTIONS, cameraLabel, parseReferenceImages, padShotNumber } from './shared'

// ── Detail dialog ───────────────────────────────────────────────

interface DetailDialogProps {
  sb: Storyboard | null
  characters: Character[]
  scenes: Scene[]
  copiedField: string | null
  uploadingField: string | null
  generatingShotImg: string | null
  generatingVideo: string | null
  generatingTts: string | null
  onClose: () => void
  onGenerateImage: (sb: Storyboard) => Promise<void>
  onGenerateVideo: (sb: Storyboard) => Promise<void>
  onGenerateTts: (sb: Storyboard) => Promise<void>
  onUpload: StoryboardPanelProps['handleUpload']
  onCopy: StoryboardPanelProps['handleCopy']
  onUpdate: StoryboardPanelProps['handleUpdateStoryboard']
}

export function ShotDetailDialog({
  sb,
  characters,
  scenes,
  copiedField,
  uploadingField,
  generatingShotImg,
  generatingVideo,
  generatingTts,
  onClose,
  onGenerateImage,
  onGenerateVideo,
  onGenerateTts,
  onUpload,
  onCopy,
  onUpdate,
}: DetailDialogProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)

  const shotTypeOptions = (() => {
    const base = [...SHOT_TYPE_OPTIONS]
    if (sb?.shotType && !base.some((o) => o.value === sb.shotType)) {
      base.unshift({ value: sb.shotType, label: shotTypeLabel(sb.shotType) })
    }
    return base
  })()

  const cameraOptions = (() => {
    const base = Object.entries(CAMERA_MOVEMENT_LABELS).map(([value, label]) => ({ value, label }))
    if (sb?.cameraMovement && !base.some((o) => o.value === sb.cameraMovement)) {
      base.unshift({ value: sb.cameraMovement, label: cameraLabel(sb.cameraMovement) })
    }
    return base
  })()

  const refImages = parseReferenceImages(sb?.referenceImages ?? null)
  const charHaystack = [sb?.description, sb?.action, sb?.dialogueChar]
    .filter(Boolean)
    .join(' ')
  const sceneHaystack = [sb?.description, sb?.action].filter(Boolean).join(' ')
  const matchedChars = charHaystack
    ? characters.filter((c) => c.imageUrl && c.name && charHaystack.includes(c.name))
    : []
  const matchedScenes = sceneHaystack
    ? scenes.filter((s) => s.imageUrl && s.location && sceneHaystack.includes(s.location))
    : []
  const hasRefs = refImages.length > 0 || matchedChars.length > 0 || matchedScenes.length > 0

  const actionBtnCls = 'border-neutral-700 bg-transparent text-neutral-300 hover:bg-neutral-800 hover:text-neutral-100'

  return (
    <Dialog
      open={!!sb}
      onOpenChange={(o) => {
        if (!o) onClose()
      }}
    >
      {sb && (
        <DialogContent
          key={sb.id}
          showCloseButton={false}
          className="max-w-[calc(100%-2rem)] gap-0 overflow-hidden border-neutral-800 bg-neutral-900 p-0 text-neutral-200 sm:max-w-3xl"
        >
          {/* a11y title (visually hidden) */}
          <DialogTitle className="sr-only">镜头详情</DialogTitle>

          {/* Custom header */}
          <div className="flex items-center justify-between gap-3 border-b border-neutral-800 px-5 py-3">
            <div className="flex min-w-0 items-center gap-2">
              <span className="text-sm font-semibold text-neutral-100">
                镜头 {padShotNumber(sb.shotNumber)}
              </span>
              {sb.title && (
                <span className="truncate text-xs text-neutral-500">{sb.title}</span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <div className="hidden items-center gap-1 sm:flex">
                {sb.firstFrameUrl && (
                  <span className="flex items-center gap-1 rounded-full border border-neutral-800 bg-neutral-950 px-2 py-0.5 text-[10px] text-emerald-400">
                    <ImageIcon className="size-2.5" />
                    图片
                  </span>
                )}
                {sb.videoUrl && (
                  <span className="flex items-center gap-1 rounded-full border border-neutral-800 bg-neutral-950 px-2 py-0.5 text-[10px] text-emerald-400">
                    <Film className="size-2.5" />
                    视频
                  </span>
                )}
                {sb.ttsAudioUrl && (
                  <span className="flex items-center gap-1 rounded-full border border-neutral-800 bg-neutral-950 px-2 py-0.5 text-[10px] text-emerald-400">
                    <AudioLines className="size-2.5" />
                    配音
                  </span>
                )}
              </div>
              <DialogClose className="rounded-md p-1 text-neutral-500 transition-colors hover:bg-neutral-800 hover:text-neutral-200">
                <X className="size-4" />
                <span className="sr-only">关闭</span>
              </DialogClose>
            </div>
          </div>

          {/* Body: left preview+prompts / right refs+editable fields */}
          <div className="grid max-h-[75vh] overflow-y-auto md:max-h-none md:grid-cols-[1fr_260px] md:overflow-hidden">
            {/* LEFT */}
            <div className="min-w-0 space-y-4 border-neutral-800 p-5 md:max-h-[75vh] md:overflow-y-auto md:border-r">
              {/* Preview */}
              <div className="relative aspect-video overflow-hidden rounded-lg bg-neutral-800">
                {sb.videoUrl ? (
                  <video
                    src={sb.videoUrl}
                    controls
                    poster={sb.firstFrameUrl || undefined}
                    preload="metadata"
                    className="size-full object-cover"
                  />
                ) : sb.firstFrameUrl ? (
                  <img
                    src={sb.firstFrameUrl}
                    alt={`镜头 ${sb.shotNumber}`}
                    className="size-full object-cover"
                  />
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
                    <Clapperboard className="size-8 text-neutral-600" />
                    <span className="text-[10px] text-neutral-600">暂无画面</span>
                  </div>
                )}
              </div>

              {/* Action row */}
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className={actionBtnCls}
                  disabled={generatingShotImg === sb.id}
                  onClick={() => void onGenerateImage(sb)}
                >
                  {generatingShotImg === sb.id ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <ImageIcon className="size-3.5" />
                  )}
                  生成图片
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className={actionBtnCls}
                  disabled={generatingVideo === sb.id}
                  onClick={() => void onGenerateVideo(sb)}
                >
                  {generatingVideo === sb.id ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Film className="size-3.5" />
                  )}
                  生成视频
                </Button>
                {sb.dialogue && (
                  <Button
                    size="sm"
                    variant="outline"
                    className={actionBtnCls}
                    disabled={generatingTts === sb.id}
                    onClick={() => void onGenerateTts(sb)}
                  >
                    {generatingTts === sb.id ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <AudioLines className="size-3.5" />
                    )}
                    生成配音
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  className={actionBtnCls}
                  disabled={uploadingField === `firstFrame-${sb.id}`}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {uploadingField === `firstFrame-${sb.id}` ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Upload className="size-3.5" />
                  )}
                  上传图片
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) {
                      void onUpload(
                        file,
                        { storyboardId: sb.id, fieldType: 'firstFrameUrl' },
                        `firstFrame-${sb.id}`
                      )
                    }
                    e.target.value = ''
                  }}
                />
              </div>

              {/* Prompts */}
              <PromptBlock
                label="图片提示词"
                text={sb.imagePrompt || ''}
                fieldId={`sb-img-${sb.id}`}
                copiedField={copiedField}
                onCopy={onCopy}
              />
              <PromptBlock
                label="视频提示词"
                text={sb.videoPrompt || ''}
                fieldId={`sb-vid-${sb.id}`}
                copiedField={copiedField}
                onCopy={onCopy}
              />
              <PromptBlock
                label="氛围"
                text={sb.atmosphere || ''}
                fieldId={`sb-atmo-${sb.id}`}
                copiedField={copiedField}
                onCopy={onCopy}
              />
              <PromptBlock
                label="背景音乐"
                text={sb.bgmPrompt || ''}
                fieldId={`sb-bgm-${sb.id}`}
                copiedField={copiedField}
                onCopy={onCopy}
              />
              <PromptBlock
                label="音效"
                text={sb.soundEffect || ''}
                fieldId={`sb-sfx-${sb.id}`}
                copiedField={copiedField}
                onCopy={onCopy}
              />
              <PromptBlock
                label={sb.dialogueChar ? `台词 · ${sb.dialogueChar}` : '台词'}
                text={sb.dialogue || ''}
                fieldId={`sb-dialogue-${sb.id}`}
                copiedField={copiedField}
                onCopy={onCopy}
                accent
                prefix={sb.dialogueChar || undefined}
              />
            </div>

            {/* RIGHT */}
            <div className="space-y-4 overflow-y-auto border-t border-neutral-800 p-5 md:max-h-[75vh] md:border-t-0">
              {/* Reference images */}
              <div>
                <h4 className="mb-2 text-xs font-semibold text-neutral-200">参考图</h4>
                {hasRefs ? (
                  <div className="grid grid-cols-2 gap-2">
                    {refImages.map((url, i) => (
                      <img
                        key={`ref-${i}`}
                        src={url}
                        alt={`参考图 ${i + 1}`}
                        loading="lazy"
                        className="aspect-square w-full rounded border border-neutral-800 object-cover transition-transform hover:scale-105"
                      />
                    ))}
                    {matchedChars.map((c) => (
                      <div key={c.id} className="flex min-w-0 flex-col items-center gap-1">
                        <img
                          src={c.imageUrl!}
                          alt={c.name}
                          loading="lazy"
                          className="aspect-square w-full rounded border border-neutral-800 object-cover transition-transform hover:scale-105"
                        />
                        <span className="w-full truncate text-center text-[9px] text-neutral-500">
                          {c.name}
                        </span>
                      </div>
                    ))}
                    {matchedScenes.map((s) => (
                      <div key={s.id} className="flex min-w-0 flex-col items-center gap-1">
                        <img
                          src={s.imageUrl!}
                          alt={s.location}
                          loading="lazy"
                          className="aspect-square w-full rounded border border-neutral-800 object-cover transition-transform hover:scale-105"
                        />
                        <span className="w-full truncate text-center text-[9px] text-neutral-500">
                          {s.location}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[10px] text-neutral-600">
                    暂无参考图 — 生成角色/场景形象后自动关联
                  </p>
                )}
              </div>

              {/* Basic info (editable) */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold text-neutral-200">基本信息</h4>

                <div className="space-y-1">
                  <label className="text-[10px] text-neutral-500" htmlFor={`sb-title-${sb.id}`}>
                    标题
                  </label>
                  <Input
                    id={`sb-title-${sb.id}`}
                    defaultValue={sb.title}
                    className="h-8 border-neutral-800 bg-neutral-950/60 text-xs text-neutral-200 placeholder:text-neutral-600"
                    onBlur={(e) => {
                      const v = e.target.value.trim()
                      if (v !== sb.title) void onUpdate(sb.id, { title: v })
                    }}
                  />
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] text-neutral-500">景别</span>
                  <Select
                    value={sb.shotType || undefined}
                    onValueChange={(v) => void onUpdate(sb.id, { shotType: v })}
                  >
                    <SelectTrigger className={DARK_SELECT_CLS}>
                      <SelectValue placeholder="选择景别" />
                    </SelectTrigger>
                    <SelectContent className={DARK_SELECT_CONTENT_CLS}>
                      {shotTypeOptions.map((o) => (
                        <SelectItem key={o.value} value={o.value} className="text-xs">
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] text-neutral-500">运镜</span>
                  <Select
                    value={sb.cameraMovement || undefined}
                    onValueChange={(v) => void onUpdate(sb.id, { cameraMovement: v })}
                  >
                    <SelectTrigger className={DARK_SELECT_CLS}>
                      <SelectValue placeholder="选择运镜" />
                    </SelectTrigger>
                    <SelectContent className={DARK_SELECT_CONTENT_CLS}>
                      {cameraOptions.map((o) => (
                        <SelectItem key={o.value} value={o.value} className="text-xs">
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-neutral-500" htmlFor={`sb-duration-${sb.id}`}>
                    时长（秒）
                  </label>
                  <Input
                    id={`sb-duration-${sb.id}`}
                    type="number"
                    step={0.5}
                    min={0.5}
                    defaultValue={String(sb.duration)}
                    className="h-8 border-neutral-800 bg-neutral-950/60 text-xs text-neutral-200"
                    onBlur={(e) => {
                      const n = Number(e.target.value)
                      if (!Number.isNaN(n) && n > 0 && n !== sb.duration) {
                        void onUpdate(sb.id, { duration: n })
                      } else {
                        e.target.value = String(sb.duration)
                      }
                    }}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-neutral-500" htmlFor={`sb-action-${sb.id}`}>
                    画面动作
                  </label>
                  <Textarea
                    id={`sb-action-${sb.id}`}
                    rows={2}
                    defaultValue={sb.action}
                    className="border-neutral-800 bg-neutral-950/60 text-xs text-neutral-200 placeholder:text-neutral-600"
                    onBlur={(e) => {
                      const v = e.target.value.trim()
                      if (v !== sb.action) void onUpdate(sb.id, { action: v })
                    }}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-neutral-500" htmlFor={`sb-dchar-${sb.id}`}>
                    台词角色
                  </label>
                  <Input
                    id={`sb-dchar-${sb.id}`}
                    defaultValue={sb.dialogueChar ?? ''}
                    placeholder="旁白"
                    className="h-8 border-neutral-800 bg-neutral-950/60 text-xs text-neutral-200 placeholder:text-neutral-600"
                    onBlur={(e) => {
                      const v = e.target.value.trim()
                      if (v !== (sb.dialogueChar ?? '')) {
                        void onUpdate(sb.id, { dialogueChar: v || null })
                      }
                    }}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] text-neutral-500" htmlFor={`sb-dialogue-${sb.id}`}>
                    台词
                  </label>
                  <Textarea
                    id={`sb-dialogue-${sb.id}`}
                    rows={2}
                    defaultValue={sb.dialogue ?? ''}
                    className="border-neutral-800 bg-neutral-950/60 text-xs text-neutral-200 placeholder:text-neutral-600"
                    onBlur={(e) => {
                      const v = e.target.value.trim()
                      if (v !== (sb.dialogue ?? '')) {
                        void onUpdate(sb.id, { dialogue: v || null })
                      }
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </DialogContent>
      )}
    </Dialog>
  )
}

