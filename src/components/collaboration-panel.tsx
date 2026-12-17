'use client'

import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Activity, MessageSquare, Users } from 'lucide-react'
import { ActivityTab } from './collaboration-panel/activity-tab'
import { CommentsTab } from './collaboration-panel/comments-tab'
import { InviteMemberDialog } from './collaboration-panel/invite-member-dialog'
import { MembersTab } from './collaboration-panel/members-tab'
import { useCollaborationPanel } from './collaboration-panel/use-collaboration-panel'

interface CollaborationPanelProps {
  dramaId: string
  episodes?: { id: string; title: string; episodeNumber: number }[]
}

export function CollaborationPanel({ dramaId, episodes = [] }: CollaborationPanelProps) {
  const panel = useCollaborationPanel(dramaId)

  // ── Render ──

  return (
    <div className="flex flex-col h-full">
      <Tabs defaultValue="members" className="flex flex-col h-full">
        <TabsList className="grid w-full grid-cols-3 mx-0 shrink-0">
          <TabsTrigger value="members" className="gap-1 text-xs">
            <Users className="size-3.5" />
            成员
            {!panel.membersLoading && (
              <span className="text-muted-foreground">({panel.members.length})</span>
            )}
          </TabsTrigger>
          <TabsTrigger value="comments" className="gap-1 text-xs">
            <MessageSquare className="size-3.5" />
            评论
            {!panel.commentsLoading && (
              <span className="text-muted-foreground">({panel.comments.length})</span>
            )}
          </TabsTrigger>
          <TabsTrigger value="activity" className="gap-1 text-xs">
            <Activity className="size-3.5" />
            动态
          </TabsTrigger>
        </TabsList>

        {/* ── Members Tab (Enhanced with online status) ── */}
        <MembersTab
          members={panel.members}
          membersLoading={panel.membersLoading}
          onlineUsers={panel.onlineUsers}
          onlineUserIds={panel.onlineUserIds}
          setInviteOpen={panel.setInviteOpen}
          handleUpdateRole={panel.handleUpdateRole}
          handleRemoveMember={panel.handleRemoveMember}
        />

        {/* ── Comments Tab (Enhanced with threads and mentions) ── */}
        <CommentsTab
          members={panel.members}
          comments={panel.comments}
          commentsLoading={panel.commentsLoading}
          newComment={panel.newComment}
          setNewComment={panel.setNewComment}
          sendingComment={panel.sendingComment}
          filterEpisodeId={panel.filterEpisodeId}
          setFilterEpisodeId={panel.setFilterEpisodeId}
          replyingTo={panel.replyingTo}
          setReplyingTo={panel.setReplyingTo}
          replyText={panel.replyText}
          setReplyText={panel.setReplyText}
          mentionOpen={panel.mentionOpen}
          mentionFilter={panel.mentionFilter}
          handleMentionInput={panel.handleMentionInput}
          insertMention={panel.insertMention}
          rootComments={panel.rootComments}
          getReplies={panel.getReplies}
          handleReply={panel.handleReply}
          handleToggleResolve={panel.handleToggleResolve}
          handleDeleteComment={panel.handleDeleteComment}
          handleAddComment={panel.handleAddComment}
          episodes={episodes}
        />

        {/* ── Activity Tab (NEW — Real-time feed) ── */}
        <ActivityTab
          activities={panel.activities}
          activitiesLoading={panel.activitiesLoading}
        />
      </Tabs>

      {/* ── Invite Member Dialog ── */}
      <InviteMemberDialog
        inviteOpen={panel.inviteOpen}
        setInviteOpen={panel.setInviteOpen}
        inviteEmail={panel.inviteEmail}
        setInviteEmail={panel.setInviteEmail}
        inviteRole={panel.inviteRole}
        setInviteRole={panel.setInviteRole}
        inviting={panel.inviting}
        handleInvite={panel.handleInvite}
      />
    </div>
  )
}
