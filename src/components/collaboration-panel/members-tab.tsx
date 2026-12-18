import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { TabsContent } from '@/components/ui/tabs'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Circle, Loader2, Trash2, UserPlus } from 'lucide-react'
import { getUserColor } from '@/lib/realtime'
import { ROLE_BADGE } from './helpers'
import type { useCollaborationPanel } from './use-collaboration-panel'

type Props = Pick<ReturnType<typeof useCollaborationPanel>,
  | 'members'
  | 'membersLoading'
  | 'onlineUsers'
  | 'onlineUserIds'
  | 'setInviteOpen'
  | 'handleUpdateRole'
  | 'handleRemoveMember'
>

export function MembersTab({
  members,
  membersLoading,
  onlineUsers,
  onlineUserIds,
  setInviteOpen,
  handleUpdateRole,
  handleRemoveMember,
}: Props) {
  return (
    <TabsContent value="members" className="flex-1 mt-0 overflow-hidden">
      {/* Online members section */}
      {onlineUsers.length > 0 && (
        <div className="px-1 py-2 border-b border-border/30">
          <div className="flex items-center gap-1.5 mb-1.5">
            <Circle className="size-2 fill-emerald-500 text-emerald-500" />
            <span className="text-[10px] font-medium text-emerald-600">
              在线 — {onlineUsers.length}
            </span>
          </div>
          <div className="flex flex-wrap gap-1">
            {onlineUsers.map((user) => (
              <div
                key={user.userId}
                className="flex items-center gap-1 bg-emerald-50 dark:bg-emerald-900/20 rounded-full pl-0.5 pr-2 py-0.5"
              >
                <Avatar className="size-5 border-2 border-emerald-400">
                  <AvatarImage src={user.userAvatar ?? undefined} />
                  <AvatarFallback className="text-[8px]" style={{ color: getUserColor(user.userId) }}>
                    {user.userName[0] || '?'}
                  </AvatarFallback>
                </Avatar>
                <span className="text-[10px] font-medium">{user.userName}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between px-1 py-2">
        <span className="text-xs text-muted-foreground">
          {members.length} 位成员
        </span>
        <Button
          variant="outline"
          size="sm"
          className="h-7 text-xs gap-1"
          onClick={() => setInviteOpen(true)}
        >
          <UserPlus className="size-3" />
          邀请
        </Button>
      </div>

      <ScrollArea className="flex-1" style={{ maxHeight: 'calc(100vh - 340px)' }}>
        {membersLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        ) : members.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground text-xs">
            暂无成员
          </div>
        ) : (
          <div className="space-y-1 px-1">
            {members.map((member) => {
              const badge = ROLE_BADGE[member.role] ?? ROLE_BADGE.viewer
              const initials = member.user.name
                ?.split(' ')
                .map((n: string) => n[0])
                .join('')
                .slice(0, 2) ?? '?'
              const isOnline = onlineUserIds.has(member.userId)

              return (
                <div
                  key={member.id}
                  className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-muted/50 transition-colors group"
                >
                  <div className="relative shrink-0">
                    <Avatar className="size-8">
                      <AvatarImage src={member.user.avatar ?? undefined} />
                      <AvatarFallback className="text-[10px] font-medium">
                        {initials}
                      </AvatarFallback>
                    </Avatar>
                    {isOnline && (
                      <div className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full bg-emerald-500 border-2 border-background" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-medium truncate">
                        {member.user.name}
                      </span>
                      <Badge
                        variant="outline"
                        className={`text-[9px] px-1.5 py-0 h-4 ${badge.className}`}
                      >
                        {badge.label}
                      </Badge>
                    </div>
                    <p className="text-[10px] text-muted-foreground truncate">
                      {isOnline ? '在线' : member.user.email}
                    </p>
                  </div>

                  {/* Actions for non-owner members */}
                  {member.role !== 'owner' && (
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      <Select
                        value={member.role}
                        onValueChange={(v) => handleUpdateRole(member.id, v)}
                      >
                        <SelectTrigger className="h-6 w-16 text-[9px] border-0 p-0 gap-0">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="editor">编辑者</SelectItem>
                          <SelectItem value="viewer">查看者</SelectItem>
                        </SelectContent>
                      </Select>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="size-6 p-0 text-muted-foreground hover:text-destructive"
                        onClick={() => handleRemoveMember(member.id)}
                      >
                        <Trash2 className="size-3" />
                      </Button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </ScrollArea>
    </TabsContent>
  )
}
