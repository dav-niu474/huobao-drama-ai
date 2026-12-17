import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog'
import { ROLE_BADGE } from './helpers'
import type { useCollaborationPanel } from './use-collaboration-panel'

type Props = Pick<ReturnType<typeof useCollaborationPanel>,
  | 'inviteOpen'
  | 'setInviteOpen'
  | 'inviteEmail'
  | 'setInviteEmail'
  | 'inviteRole'
  | 'setInviteRole'
  | 'inviting'
  | 'handleInvite'
>

export function InviteMemberDialog({
  inviteOpen,
  setInviteOpen,
  inviteEmail,
  setInviteEmail,
  inviteRole,
  setInviteRole,
  inviting,
  handleInvite,
}: Props) {
  return (
    <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>邀请成员</DialogTitle>
          <DialogDescription>输入用户邮箱邀请其加入项目</DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          <div className="space-y-1.5">
            <label className="text-sm font-medium">邮箱地址</label>
            <Input
              placeholder="user@example.com"
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleInvite()}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium">角色</label>
            <Select value={inviteRole} onValueChange={setInviteRole}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="editor">
                  <div className="flex items-center gap-2">
                    <Badge className={ROLE_BADGE.editor.className}>编辑者</Badge>
                    <span className="text-xs text-muted-foreground">可编辑内容和生成</span>
                  </div>
                </SelectItem>
                <SelectItem value="viewer">
                  <div className="flex items-center gap-2">
                    <Badge className={ROLE_BADGE.viewer.className}>查看者</Badge>
                    <span className="text-xs text-muted-foreground">仅可查看内容</span>
                  </div>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setInviteOpen(false)}>
            取消
          </Button>
          <Button onClick={handleInvite} disabled={inviting || !inviteEmail.trim()}>
            {inviting ? '邀请中...' : '发送邀请'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
