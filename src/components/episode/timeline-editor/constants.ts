import type { Storyboard } from '@/lib/store'
import type { TransitionType } from '../timeline-store'

export const TRACK_HEIGHTS = {
  video: 56,
  audio: 40,
  subtitle: 30,
  ruler: 28,
} as const

export const STATUS_COLORS: Record<string, string> = {
  pending: 'bg-zinc-600/60 border-zinc-500/40',
  image_generated: 'bg-sky-700/60 border-sky-500/40',
  video_generated: 'bg-emerald-700/60 border-emerald-500/40',
  composed: 'bg-purple-700/60 border-purple-500/40',
}

export const STATUS_BORDER_COLORS: Record<string, string> = {
  pending: 'border-l-zinc-400',
  image_generated: 'border-l-sky-400',
  video_generated: 'border-l-emerald-400',
  composed: 'border-l-purple-400',
}

export const TRANSITION_LABELS: Record<TransitionType, string> = {
  cut: '直切',
  dissolve: '叠化',
  fadeIn: '淡入',
  fadeOut: '淡出',
  wipeLeft: '左擦',
  wipeRight: '右擦',
}

export const TRANSITION_ICONS: Record<TransitionType, string> = {
  cut: '✂',
  dissolve: '◇',
  fadeIn: '◐',
  fadeOut: '◑',
  wipeLeft: '◀',
  wipeRight: '▶',
}

export function getStoryboardStatus(sb: Storyboard): string {
  if (sb.composedUrl) return 'composed'
  if (sb.videoUrl) return 'video_generated'
  if (sb.firstFrameUrl) return 'image_generated'
  return 'pending'
}

export function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  const ms = Math.floor((seconds % 1) * 100)
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}.${ms.toString().padStart(2, '0')}`
}
