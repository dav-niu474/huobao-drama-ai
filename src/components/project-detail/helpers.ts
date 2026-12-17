const STYLE_ENTRIES: [string, string][] = [
  ['realistic', 'styleRealistic'],
  ['anime', 'styleAnime'],
  ['cinematic', 'styleCinematic'],
  ['comic', 'styleComic'],
  ['watercolor', 'styleWatercolor'],
  ['3d', 'style3d'],
]

export function buildStyleLabels(tp: (key: string) => string): Record<string, string> {
  const labels: Record<string, string> = {}
  for (const [key, labelKey] of STYLE_ENTRIES) {
    labels[key] = tp(labelKey)
  }
  return labels
}

export function scriptStatusLabel(status: string, tp: (key: string) => string): { label: string; color: string } {
  switch (status) {
    case 'completed':
      return { label: tp('scriptStatusCompleted'), color: 'bg-emerald-500' }
    case 'processing':
      return { label: tp('scriptStatusProcessing'), color: 'bg-amber-500' }
    case 'failed':
      return { label: tp('scriptStatusFailed'), color: 'bg-red-500' }
    default:
      return { label: tp('scriptStatusPending'), color: 'bg-zinc-500' }
  }
}

export function relativeTime(dateStr: string, tc: (key: string, opts?: Record<string, number>) => string): string {
  const now = Date.now()
  const then = new Date(dateStr).getTime()
  const diff = Math.max(0, now - then)
  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return tc('justNow')
  if (minutes < 60) return tc('minutesAgo', { count: minutes })
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return tc('hoursAgo', { count: hours })
  const days = Math.floor(hours / 24)
  if (days < 30) return tc('daysAgo', { count: days })
  return tc('monthsAgo', { count: Math.floor(days / 30) })
}

export function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return ''
  const m = Math.floor(seconds / 60)
  const s = Math.round(seconds % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

export function isLocked(lockedConfig: string | null | undefined): boolean {
  return !!lockedConfig && lockedConfig !== 'null'
}
