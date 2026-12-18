'use client'

import { useState, useCallback } from 'react'
import { Copy, Check, PencilLine } from 'lucide-react'
import { Button } from '@/components/ui/button'

// ── Inline editable field ────────────────────────────────────

function InlineField({
  label,
  value,
  fieldId,
  charId,
  sceneId,
  copiedField,
  handleCopy,
  onUpdate,
  multiline = false,
}: {
  label: string
  value: string
  fieldId: string
  charId?: string
  sceneId?: string
  copiedField: string | null
  handleCopy: (text: string, fieldId: string) => Promise<void>
  onUpdate?: (id: string, field: string, val: string) => void
  multiline?: boolean
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)

  const handleStartEdit = useCallback(() => {
    setDraft(value)
    setEditing(true)
  }, [value])

  const handleFinishEdit = useCallback(() => {
    setEditing(false)
    if (draft !== value && onUpdate) {
      if (charId) onUpdate(charId, fieldId, draft)
      if (sceneId) onUpdate(sceneId, fieldId, draft)
    }
  }, [draft, value, onUpdate, charId, sceneId, fieldId])

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        handleFinishEdit()
      }
      if (e.key === 'Escape') {
        setDraft(value)
        setEditing(false)
      }
    },
    [handleFinishEdit, value]
  )

  const isCopied = copiedField === fieldId

  return (
    <div className="group/field">
      <div className="flex items-center gap-1.5 mb-0.5">
        <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">
          {label}
        </span>
        <div className="flex items-center gap-0.5 opacity-0 group-hover/field:opacity-100 transition-opacity">
          {value && (
            <Button
              size="sm"
              variant="ghost"
              className="size-5 p-0"
              onClick={() => handleCopy(value, fieldId)}
            >
              {isCopied ? (
                <Check className="size-3 text-emerald-500" />
              ) : (
                <Copy className="size-3" />
              )}
            </Button>
          )}
          {onUpdate && !editing && (
            <Button
              size="sm"
              variant="ghost"
              className="size-5 p-0"
              onClick={handleStartEdit}
            >
              <PencilLine className="size-3" />
            </Button>
          )}
        </div>
      </div>
      {editing ? (
        multiline ? (
          <textarea
            className="w-full text-xs bg-muted/50 border border-border rounded-md px-2 py-1.5 resize-none focus:outline-none focus:ring-1 focus:ring-primary min-h-[60px]"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={handleFinishEdit}
            onKeyDown={handleKeyDown}
            autoFocus
          />
        ) : (
          <input
            className="w-full text-xs bg-muted/50 border border-border rounded-md px-2 py-1 focus:outline-none focus:ring-1 focus:ring-primary"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={handleFinishEdit}
            onKeyDown={handleKeyDown}
            autoFocus
          />
        )
      ) : (
        <p className={`text-xs ${value ? 'text-foreground' : 'text-muted-foreground/60 italic'}`}>
          {value || '—'}
        </p>
      )}
    </div>
  )
}

// ── Role label helper ────────────────────────────────────────

function roleLabel(role: string): string {
  const map: Record<string, string> = {
    protagonist: '主角',
    antagonist: '反派',
    supporting: '配角',
  }
  return map[role] ?? role
}

// ── Gender label helper ──────────────────────────────────────

function genderLabel(gender: string): string {
  const map: Record<string, string> = {
    male: '男',
    female: '女',
    other: '其他',
  }
  return map[gender] ?? gender
}


export { InlineField, roleLabel, genderLabel }
