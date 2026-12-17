import type { Drama } from '@/lib/store'

export const GENRE_KEYS = ['genreUrban', 'genreAncient', 'genreMystery', 'genreScifi', 'genreSweet', 'genreRevenge', 'genreInspirational', 'genreCampus'] as const
export const GENRE_VALUES = ['都市', '古装', '悬疑', '科幻', '甜宠', '复仇', '励志', '校园']
export const STYLE_ENTRIES: [string, string][] = [
  ['realistic', 'styleRealistic'],
  ['anime', 'styleAnime'],
  ['cinematic', 'styleCinematic'],
  ['comic', 'styleComic'],
  ['watercolor', 'styleWatercolor'],
  ['3d', 'style3d'],
]
export const DURATION_OPTIONS = ['90s', '120s', '180s', '300s'] as const
export const DURATION_KEYS = ['duration90s', 'duration120s', 'duration180s', 'duration300s'] as const
export const PLATFORM_ENTRIES: [string, string][] = [
  ['douyin', 'platformDouyin'],
  ['kuaishou', 'platformKuaishou'],
  ['wechat', 'platformWechat'],
  ['longvideo', 'platformLongvideo'],
]

export function relativeTime(dateStr: string, t: any): string {
  const now = Date.now()
  const then = new Date(dateStr).getTime()
  const diff = Math.max(0, now - then)
  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return t('justNow')
  if (minutes < 60) return t('minutesAgo', { count: minutes })
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return t('hoursAgo', { count: hours })
  const days = Math.floor(hours / 24)
  if (days < 30) return t('daysAgo', { count: days })
  const months = Math.floor(days / 30)
  if (months < 12) return t('monthsAgo', { count: months })
  return t('yearsAgo', { count: Math.floor(months / 12) })
}

export function getStyleLabel(value: string, t: any): string {
  const key = STYLE_ENTRIES.find(([v]) => v === value)?.[1]
  return key ? t(key) : value
}

export function computeCardProgress(drama: Drama) {
  const p = drama.progress
  const epCount = drama._count?.episodes ?? 0
  if (!p || (epCount === 0 && p.storyboards === 0)) return { overallPercent: 0, scriptPct: 0, footagePct: 0 }
  const scriptPct = epCount > 0 ? p.scriptedEpisodes / epCount : 0
  const footagePct = p.storyboards > 0 ? (p.shotsWithImage + p.shotsWithVideo + p.shotsComposed) / (p.storyboards * 3) : 0
  return { overallPercent: Math.min(100, Math.round(((scriptPct + footagePct) / 2) * 100)), scriptPct: Math.round(scriptPct * 100), footagePct: Math.round(footagePct * 100) }
}
