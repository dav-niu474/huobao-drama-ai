import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { TabsContent } from '@/components/ui/tabs'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Circle, Loader2 } from 'lucide-react'
import { getUserColor } from '@/lib/realtime'
import { ACTIVITY_ICONS, relativeTime } from './helpers'
import type { useCollaborationPanel } from './use-collaboration-panel'

type Props = Pick<ReturnType<typeof useCollaborationPanel>,
  | 'activities'
  | 'activitiesLoading'
>

export function ActivityTab({
  activities,
  activitiesLoading,
}: Props) {
  return (
    <TabsContent value="activity" className="flex-1 mt-0 overflow-hidden flex flex-col">
      <ScrollArea className="flex-1" style={{ maxHeight: 'calc(100vh - 280px)' }}>
        {activitiesLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        ) : activities.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground text-xs">
            暂无动态
          </div>
        ) : (
          <div className="space-y-0.5 px-1">
            {activities.map((activity, index) => (
              <div
                key={activity.id}
                className="flex items-start gap-2 p-2 rounded-lg hover:bg-muted/30 transition-colors"
              >
                <div className="shrink-0 mt-0.5">
                  {ACTIVITY_ICONS[activity.type] ?? <Circle className="size-3 text-zinc-300" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Avatar className="size-4">
                      <AvatarImage src={activity.userAvatar ?? undefined} />
                      <AvatarFallback
                        className="text-[7px]"
                        style={{ color: getUserColor(activity.userId) }}
                      >
                        {activity.userName[0] || '?'}
                      </AvatarFallback>
                    </Avatar>
                    <span className="text-[11px]">
                      <span className="font-medium">{activity.userName}</span>
                      <span className="text-muted-foreground"> {activity.description}</span>
                    </span>
                  </div>
                  <span className="text-[9px] text-muted-foreground">
                    {relativeTime(activity.createdAt)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </ScrollArea>
    </TabsContent>
  )
}
