'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Loader2, Plus } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'

export function PublishTemplateDialog({
  open,
  onOpenChange,
  onPublished,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onPublished: () => void
}) {
  const tm = useTranslations('marketplace')
  const tc = useTranslations('common')

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [personality, setPersonality] = useState('')
  const [appearance, setAppearance] = useState('')
  const [category, setCategory] = useState('现代')
  const [licenseType, setLicenseType] = useState('free')
  const [price, setPrice] = useState(0)
  const [tags, setTags] = useState('')
  const [saving, setSaving] = useState(false)
  const { toast } = useToast()

  const handlePublish = async () => {
    if (!name.trim()) {
      toast({ title: tm('enterTemplateName'), variant: 'destructive' })
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/marketplace/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          description,
          personality,
          appearance,
          category,
          licenseType,
          price: licenseType === 'free' ? 0 : price,
          tags: tags.split(',').map(t => t.trim()).filter(Boolean),
        }),
      })
      if (!res.ok) throw new Error(tm('publishFailed'))
      toast({ title: tm('publishSuccess') })
      onOpenChange(false)
      onPublished()
      setName('')
      setDescription('')
      setPersonality('')
      setAppearance('')
      setCategory('现代')
      setLicenseType('free')
      setPrice(0)
      setTags('')
    } catch (err) {
      toast({ title: tm('publishFailed'), description: String(err), variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{tm('publishCharacterTemplate')}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label className="text-xs">{tm('templateName')} *</Label>
            <Input value={name} onChange={e => setName(e.target.value)} className="text-xs" placeholder={tm('templateNamePlaceholder')} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">{tm('templateDescription')}</Label>
            <Textarea value={description} onChange={e => setDescription(e.target.value)} className="text-xs" rows={2} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">{tm('templatePersonality')}</Label>
            <Textarea value={personality} onChange={e => setPersonality(e.target.value)} className="text-xs" rows={2} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">{tm('templateAppearance')}</Label>
            <Textarea value={appearance} onChange={e => setAppearance(e.target.value)} className="text-xs" rows={2} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">{tm('templateCategory')}</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger className="text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="古风">{tm('categoryAncient')}</SelectItem>
                  <SelectItem value="现代">{tm('categoryModern')}</SelectItem>
                  <SelectItem value="科幻">{tm('categoryScifi')}</SelectItem>
                  <SelectItem value="奇幻">{tm('categoryFantasy')}</SelectItem>
                  <SelectItem value="职场">{tm('categoryWorkplace')}</SelectItem>
                  <SelectItem value="校园">{tm('categoryCampus')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">{tm('licenseType')}</Label>
              <Select value={licenseType} onValueChange={setLicenseType}>
                <SelectTrigger className="text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="free">{tm('free')}</SelectItem>
                  <SelectItem value="paid">{tm('paid')}</SelectItem>
                  <SelectItem value="exclusive">{tm('exclusive')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          {licenseType !== 'free' && (
            <div className="space-y-1.5">
              <Label className="text-xs">{tm('priceYuan')}</Label>
              <Input type="number" value={price} onChange={e => setPrice(Number(e.target.value))} className="text-xs" />
            </div>
          )}
          <div className="space-y-1.5">
            <Label className="text-xs">{tm('tagsLabel')}</Label>
            <Input value={tags} onChange={e => setTags(e.target.value)} className="text-xs" placeholder={tm('tagsPlaceholder')} />
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>{tc('cancel')}</Button>
          <Button size="sm" onClick={handlePublish} disabled={saving}>
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
            {tc('create')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
