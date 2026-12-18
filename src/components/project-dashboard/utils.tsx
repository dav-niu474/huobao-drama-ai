import { Badge } from '@/components/ui/badge'

export function relativeTime(dateStr: string, tc: (key: string, params?: Record<string, number>) => string): string {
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

function getProgressColor(value: number): string {
  if (value > 70) return 'bg-emerald-500'
  if (value > 30) return 'bg-amber-500'
  return 'bg-red-500'
}

export function getProgressIndicatorClass(value: number): string {
  if (value > 70) return '[&>div]:bg-emerald-500'
  if (value > 30) return '[&>div]:bg-amber-500'
  return '[&>div]:bg-red-500'
}

export function getStatusBadge(status: string, tc: (key: string) => string) {
  switch (status) {
    case 'completed':
      return <Badge variant="secondary" className="text-[10px] bg-emerald-500/10 text-emerald-600 border-emerald-500/20">{tc('completed')}</Badge>
    case 'in-progress':
    case 'processing':
      return <Badge variant="secondary" className="text-[10px] bg-amber-500/10 text-amber-600 border-amber-500/20">{tc('inProgress')}</Badge>
    case 'failed':
      return <Badge variant="destructive" className="text-[10px]">{tc('failed')}</Badge>
    default:
      return <Badge variant="outline" className="text-[10px]">{tc('pending')}</Badge>
  }
}

