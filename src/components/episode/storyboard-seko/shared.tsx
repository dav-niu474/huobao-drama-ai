import { AudioLines, Clapperboard, Copy, Film, Image as ImageIcon, Loader2, Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { shotTypeLabel } from '../helpers'
import type { Storyboard } from '@/lib/store'

export type ViewMode = 'grid' | 'strip'

// ── Local option lists (value strings match helpers.tsx shotTypeLabel map) ──

export const SHOT_TYPE_OPTIONS: { value: string; label: string }[] = [
  { value: 'close-up', label: '特写' },
  { value: 'medium-close-up', label: '近景' },
  { value: 'medium', label: '中景' },
  { value: 'full-shot', label: '全景' },
  { value: 'long-shot', label: '远景' },
]

// Reuses the cameraMovement vocabulary from the storyboard agent prompt library
export const CAMERA_MOVEMENT_LABELS: Record<string, string> = {
  static: '静止',
  'pan-left': '左摇',
  'pan-right': '右摇',
  'tilt-up': '上摇',
  'tilt-down': '下摇',
  'zoom-in': '推近',
  'zoom-out': '拉远',
  'dolly-in': '推轨进',
  'dolly-out': '推轨出',
  tracking: '跟随',
  'crane-up': '升起',
  'crane-down': '下降',
  handheld: '手持',
  steady: '稳定',
}

export function cameraLabel(value: string): string {
  return CAMERA_MOVEMENT_LABELS[value] ?? value
}

// ── Small local helpers ─────────────────────────────────────────

export function parseReferenceImages(raw: string | null): string[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (Array.isArray(parsed)) {
      return parsed.filter((u): u is string => typeof u === 'string')
    }
    return []
  } catch {
    return []
  }
}

export function padShotNumber(n: number): string {
  return String(n).padStart(2, '0')
}

// Shared custom scrollbar styling for dark scroll containers
export const SCROLLBAR_CLS =
  '[scrollbar-width:thin] [scrollbar-color:#262626_transparent] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-neutral-800 hover:[&::-webkit-scrollbar-thumb]:bg-neutral-700'

export const DARK_SELECT_CLS = 'h-8 w-full text-xs border-neutral-800 bg-neutral-950/60 text-neutral-200'
export const DARK_SELECT_CONTENT_CLS = 'bg-neutral-900 border-neutral-800 text-neutral-200'

// ── Status dots (图片 / 视频 / 配音) ────────────────────────────

export function StatusDots({ sb, className }: { sb: Storyboard; className?: string }) {
  return (
    <div className={cn('flex items-center gap-1', className)}>
      <span className="rounded bg-neutral-950/80 p-1">
        <ImageIcon
          className={cn('size-3', sb.firstFrameUrl ? 'text-emerald-400' : 'text-neutral-700')}
        />
      </span>
      <span className="rounded bg-neutral-950/80 p-1">
        <Film
          className={cn('size-3', sb.videoUrl ? 'text-emerald-400' : 'text-neutral-700')}
        />
      </span>
      <span className="rounded bg-neutral-950/80 p-1">
        <AudioLines
          className={cn('size-3', sb.ttsAudioUrl ? 'text-emerald-400' : 'text-neutral-700')}
        />
      </span>
    </div>
  )
}

// ── Media area shared by grid cards / strip rows / dialog preview ──

export function ShotMedia({
  sb,
  overlay,
  showBadge = true,
}: {
  sb: Storyboard
  overlay: string | null
  showBadge?: boolean
}) {
  return (
    <>
      {sb.videoUrl ? (
        <video
          src={sb.videoUrl}
          muted
          loop
          playsInline
          poster={sb.firstFrameUrl || undefined}
          className="size-full object-cover"
          onMouseEnter={(e) => {
            void e.currentTarget.play().catch(() => {})
          }}
          onMouseLeave={(e) => {
            e.currentTarget.pause()
            e.currentTarget.currentTime = 0
          }}
        />
      ) : sb.firstFrameUrl ? (
        <img
          src={sb.firstFrameUrl}
          alt={`镜头 ${sb.shotNumber}`}
          loading="lazy"
          className="size-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
          <Clapperboard className="size-6 text-neutral-600" />
          <span className="text-[10px] text-neutral-600">暂无画面</span>
        </div>
      )}

      {showBadge && (
        <span className="absolute left-1.5 top-1.5 z-[5] rounded bg-neutral-950/80 px-1.5 py-0.5 text-[10px] font-bold text-lime-300 backdrop-blur">
          #{padShotNumber(sb.shotNumber)}
        </span>
      )}

      {overlay && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-1 bg-neutral-950/60 text-[10px] text-neutral-300">
          <Loader2 className="size-4 animate-spin text-lime-300" />
          <span>{overlay}</span>
        </div>
      )}
    </>
  )
}

// ── Prompt block with copy button ───────────────────────────────

export function PromptBlock({
  label,
  text,
  fieldId,
  copiedField,
  onCopy,
  accent,
  prefix,
}: {
  label: string
  text: string
  fieldId: string
  copiedField: string | null
  onCopy: (text: string, fieldId: string) => void
  accent?: boolean
  prefix?: string
}) {
  if (!text) return null
  const copied = copiedField === fieldId
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-[10px] uppercase tracking-wide text-neutral-500">{label}</span>
        <button
          type="button"
          onClick={() => {
            void onCopy(text, fieldId)
          }}
          title="复制"
          className="rounded p-1 text-neutral-500 transition-colors hover:bg-neutral-800 hover:text-neutral-200"
        >
          {copied ? <Check className="size-3 text-emerald-400" /> : <Copy className="size-3" />}
        </button>
      </div>
      <div
        className={cn(
          'max-h-32 overflow-y-auto rounded border p-2.5 text-[11px] leading-5 whitespace-pre-wrap',
          accent
            ? 'border-lime-300/20 bg-lime-300/5 font-sans text-neutral-200'
            : 'border-neutral-800 bg-neutral-950/60 font-mono text-neutral-300',
          SCROLLBAR_CLS
        )}
      >
        {prefix && <span className="font-semibold text-lime-300">{prefix}：</span>}
        {text}
      </div>
    </div>
  )
}

