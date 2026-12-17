import { Circle, Lock, LogIn, LogOut, MessageSquare, Pencil } from 'lucide-react'

export function relativeTime(dateStr: string): string {
  const now = Date.now()
  const then = new Date(dateStr).getTime()
  const diff = Math.max(0, now - then)
  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return `${minutes}分钟前`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}小时前`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}天前`
  return `${Math.floor(days / 30)}个月前`
}

export const ROLE_BADGE: Record<string, { label: string; className: string }> = {
  owner: { label: '所有者', className: 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:border-amber-800' },
  editor: { label: '编辑者', className: 'bg-sky-100 text-sky-700 border-sky-200 dark:bg-sky-900/30 dark:text-sky-400 dark:border-sky-800' },
  viewer: { label: '查看者', className: 'bg-zinc-100 text-zinc-600 border-zinc-200 dark:bg-zinc-800/30 dark:text-zinc-400 dark:border-zinc-700' },
}

export const ACTIVITY_ICONS: Record<string, React.ReactNode> = {
  user_join: <LogIn className="size-3 text-emerald-500" />,
  user_leave: <LogOut className="size-3 text-zinc-400" />,
  storyboard_update: <Pencil className="size-3 text-amber-500" />,
  comment_add: <MessageSquare className="size-3 text-sky-500" />,
  comment_reply: <MessageSquare className="size-3 text-violet-500" />,
  lock_resource: <Lock className="size-3 text-red-500" />,
  unlock_resource: <Lock className="size-3 text-emerald-500" />,
  cursor_move: <Circle className="size-3 text-zinc-300" />,
}
