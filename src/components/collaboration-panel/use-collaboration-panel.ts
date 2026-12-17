import { useEffect, useState, useCallback } from 'react'
import { api } from '@/lib/api'
import { useToast } from '@/hooks/use-toast'
import { getRealtimeClient, type PresenceInfo, type ActivityItem } from '@/lib/realtime'
import type { Member, CommentData } from './types'

export function useCollaborationPanel(dramaId: string) {
  const { toast } = useToast()
  const client = getRealtimeClient()

  // Members state
  const [members, setMembers] = useState<Member[]>([])
  const [membersLoading, setMembersLoading] = useState(true)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState('viewer')
  const [inviting, setInviting] = useState(false)

  // Comments state
  const [comments, setComments] = useState<CommentData[]>([])
  const [commentsLoading, setCommentsLoading] = useState(true)
  const [newComment, setNewComment] = useState('')
  const [sendingComment, setSendingComment] = useState(false)
  const [filterEpisodeId, setFilterEpisodeId] = useState<string>('_all')
  const [replyingTo, setReplyingTo] = useState<string | null>(null)
  const [replyText, setReplyText] = useState('')

  // Presence state (online users)
  const [onlineUsers, setOnlineUsers] = useState<PresenceInfo[]>([])
  const onlineUserIds = new Set(onlineUsers.map((u) => u.userId))

  // Activity feed state
  const [activities, setActivities] = useState<ActivityItem[]>([])
  const [activitiesLoading, setActivitiesLoading] = useState(true)

  // Mention state
  const [mentionOpen, setMentionOpen] = useState(false)
  const [mentionFilter, setMentionFilter] = useState('')

  // Fetch members
  const fetchMembers = useCallback(async () => {
    try {
      const res = await api.members.list(dramaId)
      setMembers(res.members)
    } catch {
      // Silently fail
    } finally {
      setMembersLoading(false)
    }
  }, [dramaId])

  // Fetch comments
  const fetchComments = useCallback(async () => {
    try {
      const params: { episodeId?: string } = {}
      if (filterEpisodeId && filterEpisodeId !== '_all') {
        params.episodeId = filterEpisodeId
      }
      const res = await api.comments.list(dramaId, params)
      setComments(res.comments)
    } catch {
      // Silently fail
    } finally {
      setCommentsLoading(false)
    }
  }, [dramaId, filterEpisodeId])

  // Fetch presence (online users)
  const fetchPresence = useCallback(async () => {
    try {
      const presences = await client.getPresence()
      setOnlineUsers(presences)
    } catch {
      // Silently fail
    }
  }, [client])

  // Fetch activities
  const fetchActivities = useCallback(async () => {
    try {
      const activities = await client.getActivities()
      setActivities(activities)
    } catch {
      // Silently fail
    } finally {
      setActivitiesLoading(false)
    }
  }, [client])

  useEffect(() => {
    fetchMembers()
  }, [fetchMembers])

  useEffect(() => {
    fetchComments()
  }, [fetchComments])

  useEffect(() => {
    fetchPresence()
    fetchActivities()
    const interval = setInterval(() => {
      fetchPresence()
      fetchActivities()
    }, 5000)
    return () => clearInterval(interval)
  }, [fetchPresence, fetchActivities])

  // Subscribe to realtime events for activity
  useEffect(() => {
    const unsub = client.onAny(() => {
      fetchActivities()
      fetchPresence()
    })
    return unsub
  }, [client, fetchActivities, fetchPresence])

  // ── Member handlers ──

  const handleInvite = async () => {
    if (!inviteEmail.trim()) return
    setInviting(true)
    try {
      await api.members.invite(dramaId, { userEmail: inviteEmail.trim(), role: inviteRole })
      toast({ title: '成员已邀请' })
      setInviteOpen(false)
      setInviteEmail('')
      setInviteRole('viewer')
      fetchMembers()
    } catch (err) {
      toast({ title: '邀请失败', description: String(err), variant: 'destructive' })
    } finally {
      setInviting(false)
    }
  }

  const handleUpdateRole = async (memberId: string, role: string) => {
    try {
      await api.members.update(dramaId, memberId, { role })
      toast({ title: '角色已更新' })
      fetchMembers()
    } catch (err) {
      toast({ title: '更新失败', description: String(err), variant: 'destructive' })
    }
  }

  const handleRemoveMember = async (memberId: string) => {
    try {
      await api.members.remove(dramaId, memberId)
      toast({ title: '成员已移除' })
      fetchMembers()
    } catch (err) {
      toast({ title: '移除失败', description: String(err), variant: 'destructive' })
    }
  }

  // ── Comment handlers ──

  const handleAddComment = async () => {
    if (!newComment.trim()) return
    setSendingComment(true)
    try {
      const params: { content: string; episodeId?: string } = { content: newComment.trim() }
      if (filterEpisodeId && filterEpisodeId !== '_all') {
        params.episodeId = filterEpisodeId
      }
      await api.comments.add(dramaId, params)
      setNewComment('')
      fetchComments()
    } catch (err) {
      toast({ title: '评论失败', description: String(err), variant: 'destructive' })
    } finally {
      setSendingComment(false)
    }
  }

  const handleReply = async (parentId: string) => {
    if (!replyText.trim()) return
    setSendingComment(true)
    try {
      const params: { content: string; episodeId?: string; parentId?: string } = {
        content: replyText.trim(),
        parentId,
      }
      if (filterEpisodeId && filterEpisodeId !== '_all') {
        params.episodeId = filterEpisodeId
      }
      await api.comments.add(dramaId, params)
      setReplyText('')
      setReplyingTo(null)
      fetchComments()
    } catch (err) {
      toast({ title: '回复失败', description: String(err), variant: 'destructive' })
    } finally {
      setSendingComment(false)
    }
  }

  const handleToggleResolve = async (commentId: string, resolved: boolean) => {
    try {
      await api.comments.update(commentId, { resolved: !resolved })
      fetchComments()
    } catch (err) {
      toast({ title: '操作失败', description: String(err), variant: 'destructive' })
    }
  }

  const handleDeleteComment = async (commentId: string) => {
    try {
      await api.comments.delete(commentId)
      toast({ title: '评论已删除' })
      fetchComments()
    } catch (err) {
      toast({ title: '删除失败', description: String(err), variant: 'destructive' })
    }
  }

  // Insert @mention into comment input
  const insertMention = (name: string, target: 'comment' | 'reply') => {
    const text = target === 'comment' ? newComment : replyText
    const setter = target === 'comment' ? setNewComment : setReplyText
    const lastAtIndex = text.lastIndexOf('@')
    if (lastAtIndex !== -1) {
      setter(text.slice(0, lastAtIndex) + `@${name} `)
    } else {
      setter(text + `@${name} `)
    }
    setMentionOpen(false)
  }

  // Handle mention detection in input
  const handleMentionInput = (value: string) => {
    const lastAtIndex = value.lastIndexOf('@')
    if (lastAtIndex !== -1) {
      const query = value.slice(lastAtIndex + 1)
      if (query.length > 0 && !query.includes(' ')) {
        setMentionFilter(query)
        setMentionOpen(true)
        return
      }
    }
    setMentionOpen(false)
  }

  // Group comments into threads
  const rootComments = comments.filter((c) => !c.parentId)
  const getReplies = (parentId: string) => comments.filter((c) => c.parentId === parentId)

  return {
    members,
    membersLoading,
    onlineUsers,
    onlineUserIds,
    setInviteOpen,
    handleUpdateRole,
    handleRemoveMember,
    comments,
    commentsLoading,
    newComment,
    setNewComment,
    sendingComment,
    filterEpisodeId,
    setFilterEpisodeId,
    replyingTo,
    setReplyingTo,
    replyText,
    setReplyText,
    mentionOpen,
    mentionFilter,
    handleMentionInput,
    insertMention,
    rootComments,
    getReplies,
    handleReply,
    handleToggleResolve,
    handleDeleteComment,
    handleAddComment,
    activities,
    activitiesLoading,
    inviteOpen,
    inviteEmail,
    setInviteEmail,
    inviteRole,
    setInviteRole,
    inviting,
    handleInvite,
  }
}
