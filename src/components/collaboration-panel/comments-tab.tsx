import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { TabsContent } from '@/components/ui/tabs'
import { ScrollArea } from '@/components/ui/scroll-area'
import { AtSign, Check, Loader2, Send, Trash2, X } from 'lucide-react'
import { relativeTime } from './helpers'
import type { useCollaborationPanel } from './use-collaboration-panel'

type Props = Pick<ReturnType<typeof useCollaborationPanel>,
  | 'members'
  | 'comments'
  | 'commentsLoading'
  | 'newComment'
  | 'setNewComment'
  | 'sendingComment'
  | 'filterEpisodeId'
  | 'setFilterEpisodeId'
  | 'replyingTo'
  | 'setReplyingTo'
  | 'replyText'
  | 'setReplyText'
  | 'mentionOpen'
  | 'mentionFilter'
  | 'handleMentionInput'
  | 'insertMention'
  | 'rootComments'
  | 'getReplies'
  | 'handleReply'
  | 'handleToggleResolve'
  | 'handleDeleteComment'
  | 'handleAddComment'
> & {
  episodes: { id: string; title: string; episodeNumber: number }[]
}

export function CommentsTab({
  members,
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
  episodes,
}: Props) {
  return (
    <TabsContent value="comments" className="flex-1 mt-0 overflow-hidden flex flex-col">
      {/* Filter bar */}
      {episodes.length > 0 && (
        <div className="px-1 py-2">
          <Select value={filterEpisodeId} onValueChange={setFilterEpisodeId}>
            <SelectTrigger className="h-7 text-xs">
              <SelectValue placeholder="筛选集数" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="_all">全部集数</SelectItem>
              {episodes.map((ep) => (
                <SelectItem key={ep.id} value={ep.id}>
                  E{String(ep.episodeNumber).padStart(2, '0')} {ep.title || `第${ep.episodeNumber}集`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <ScrollArea className="flex-1" style={{ maxHeight: 'calc(100vh - 380px)' }}>
        {commentsLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        ) : comments.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground text-xs">
            暂无评论
          </div>
        ) : (
          <div className="space-y-2 px-1">
            {rootComments.map((comment) => {
              const replies = getReplies(comment.id)
              return (
                <div
                  key={comment.id}
                  className={`p-2.5 rounded-lg border transition-colors ${
                    comment.resolved
                      ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-800/30 dark:bg-emerald-900/10'
                      : 'border-border/50 bg-background'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <Avatar className="size-6 shrink-0 mt-0.5">
                      <AvatarImage src={comment.user.avatar ?? undefined} />
                      <AvatarFallback className="text-[8px]">
                        {comment.user.name?.[0] ?? '?'}
                      </AvatarFallback>
                    </Avatar>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <span className="text-[11px] font-medium">
                          {comment.user.name}
                        </span>
                        {comment.resolved && (
                          <Badge
                            variant="outline"
                            className="text-[8px] px-1 py-0 h-3.5 bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:border-emerald-800"
                          >
                            <Check className="size-2 mr-0.5" />
                            已解决
                          </Badge>
                        )}
                        <span className="text-[9px] text-muted-foreground ml-auto shrink-0">
                          {relativeTime(comment.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-foreground/90 break-words">
                        {comment.content}
                      </p>
                    </div>
                  </div>

                  {/* Replies */}
                  {replies.length > 0 && (
                    <div className="mt-2 pl-8 space-y-1.5 border-l-2 border-border/30 ml-3">
                      {replies.map((reply) => (
                        <div key={reply.id} className="flex items-start gap-1.5">
                          <Avatar className="size-4 shrink-0 mt-0.5">
                            <AvatarImage src={reply.user.avatar ?? undefined} />
                            <AvatarFallback className="text-[7px]">
                              {reply.user.name?.[0] ?? '?'}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <span className="text-[10px] font-medium">{reply.user.name}</span>
                            <span className="text-[10px] text-foreground/80 ml-1 break-words">{reply.content}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Reply input */}
                  {replyingTo === comment.id ? (
                    <div className="mt-2 pl-8 ml-3">
                      <div className="flex items-center gap-1 relative">
                        <Input
                          placeholder="回复..."
                          value={replyText}
                          onChange={(e) => {
                            setReplyText(e.target.value)
                            handleMentionInput(e.target.value)
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault()
                              handleReply(comment.id)
                            }
                            if (e.key === 'Escape') {
                              setReplyingTo(null)
                              setReplyText('')
                            }
                          }}
                          className="h-7 text-[10px]"
                          autoFocus
                          disabled={sendingComment}
                        />
                        <Button
                          size="sm"
                          className="h-7 w-7 p-0 shrink-0"
                          onClick={() => handleReply(comment.id)}
                          disabled={!replyText.trim() || sendingComment}
                        >
                          {sendingComment ? <Loader2 className="size-3 animate-spin" /> : <Send className="size-3" />}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0 shrink-0"
                          onClick={() => {
                            setReplyingTo(null)
                            setReplyText('')
                          }}
                        >
                          <X className="size-3" />
                        </Button>
                      </div>
                      {/* @mention dropdown */}
                      {mentionOpen && (
                        <div className="absolute mt-1 border rounded-md bg-popover p-1 max-h-20 overflow-y-auto z-50 shadow-md">
                          {members
                            .filter((m) => m.user.name.toLowerCase().includes(mentionFilter.toLowerCase()))
                            .slice(0, 5)
                            .map((m) => (
                              <button
                                key={m.userId}
                                className="flex items-center gap-1.5 w-full px-2 py-1 text-[10px] hover:bg-muted rounded"
                                onClick={() => insertMention(m.user.name, 'reply')}
                              >
                                <Avatar className="size-4">
                                  <AvatarFallback className="text-[7px]">{m.user.name[0]}</AvatarFallback>
                                </Avatar>
                                <span>{m.user.name}</span>
                              </button>
                            ))}
                        </div>
                      )}
                    </div>
                  ) : null}

                  {/* Comment actions */}
                  <div className="flex items-center justify-end gap-1 mt-1.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-5 px-1.5 text-[9px] gap-0.5 text-muted-foreground hover:text-primary"
                      onClick={() => {
                        setReplyingTo(comment.id)
                        setReplyText('')
                      }}
                    >
                      <AtSign className="size-2.5" />
                      回复
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className={`h-5 px-1.5 text-[9px] gap-0.5 ${
                        comment.resolved
                          ? 'text-emerald-600 hover:text-emerald-700'
                          : 'text-muted-foreground hover:text-emerald-600'
                      }`}
                      onClick={() => handleToggleResolve(comment.id, comment.resolved)}
                    >
                      {comment.resolved ? (
                        <>
                          <Check className="size-2.5" />
                          取消解决
                        </>
                      ) : (
                        <>
                          <Check className="size-2.5" />
                          标记解决
                        </>
                      )}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-5 px-1.5 text-[9px] gap-0.5 text-muted-foreground hover:text-destructive"
                      onClick={() => handleDeleteComment(comment.id)}
                    >
                      <Trash2 className="size-2.5" />
                      删除
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </ScrollArea>

      {/* Add comment input with @mention support */}
      <div className="border-t border-border/50 p-2 mt-auto relative">
        <div className="flex items-center gap-1.5">
          <Input
            placeholder="添加评论... (@提及成员)"
            value={newComment}
            onChange={(e) => {
              setNewComment(e.target.value)
              handleMentionInput(e.target.value)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                handleAddComment()
              }
            }}
            className="h-8 text-xs"
            disabled={sendingComment}
          />
          <Button
            size="sm"
            className="h-8 w-8 p-0 shrink-0"
            onClick={handleAddComment}
            disabled={!newComment.trim() || sendingComment}
          >
            {sendingComment ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Send className="size-3.5" />
            )}
          </Button>
        </div>
        {/* @mention dropdown */}
        {mentionOpen && (
          <div className="absolute bottom-12 left-2 right-10 border rounded-md bg-popover p-1 max-h-24 overflow-y-auto z-50 shadow-md">
            {members
              .filter((m) => m.user.name.toLowerCase().includes(mentionFilter.toLowerCase()))
              .slice(0, 5)
              .map((m) => (
                <button
                  key={m.userId}
                  className="flex items-center gap-1.5 w-full px-2 py-1 text-xs hover:bg-muted rounded"
                  onClick={() => insertMention(m.user.name, 'comment')}
                >
                  <Avatar className="size-5">
                    <AvatarImage src={m.user.avatar ?? undefined} />
                    <AvatarFallback className="text-[8px]">{m.user.name[0]}</AvatarFallback>
                  </Avatar>
                  <span>{m.user.name}</span>
                </button>
              ))}
          </div>
        )}
      </div>
    </TabsContent>
  )
}
