'use client'

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { DialogSteps } from './script-upload-dialog/dialog-steps'
import { StepIndicator } from './script-upload-dialog/step-indicator'
import { useScriptUploadDialog } from './script-upload-dialog/use-script-upload-dialog'

interface ScriptUploadDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

// ── Main Component ─────────────────────────────────────────

export function ScriptUploadDialog({
  open,
  onOpenChange,
  onSuccess,
}: ScriptUploadDialogProps) {
  const dialog = useScriptUploadDialog(onOpenChange, onSuccess)

  return (
    <Dialog open={open} onOpenChange={dialog.handleClose}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>上传剧本创建项目</DialogTitle>
          <DialogDescription>
            {dialog.step === 0 && '上传剧本文件，AI自动解析并创建项目'}
            {dialog.step === 1 && 'AI正在解析剧本结构...'}
            {dialog.step === 2 && '确认信息后创建项目'}
          </DialogDescription>
        </DialogHeader>

        <StepIndicator current={dialog.step} />

        <DialogSteps {...dialog} />
      </DialogContent>
    </Dialog>
  )
}
