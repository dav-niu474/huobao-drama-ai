'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { motion } from 'framer-motion'
import type { Asset } from '@/lib/store'
import { api } from '@/lib/api'
import { useToast } from '@/hooks/use-toast'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { UserCircle, MapPin, Package, Trash2, Download, Loader2, Globe, Lock, Eye } from 'lucide-react'

// ── Category config ──────────────────────────────────────────

export const CATEGORY_CONFIG = [
  { value: 'character', icon: UserCircle, labelKey: 'character' as const },
  { value: 'scene', icon: MapPin, labelKey: 'scene' as const },
  { value: 'prop', icon: Package, labelKey: 'prop' as const },
] as const

export function categoryIcon(cat: string) {
  return CATEGORY_CONFIG.find((c) => c.value === cat)?.icon ?? Package
}

// ── Asset Card ───────────────────────────────────────────────

export function AssetCard({
  asset,
  onSelect,
  onDelete,
  onApply,
  dramas,
}: {
  asset: Asset
  onSelect: () => void
  onDelete: () => void
  onApply: (dramaId: string) => void
  dramas: { id: string; title: string }[]
}) {
  const ta = useTranslations('assetLibrary')
  const tc = useTranslations('common')

  const [applying, setApplying] = useState(false)
  const [showApplyMenu, setShowApplyMenu] = useState(false)
  const Icon = categoryIcon(asset.category)
  const tags = JSON.parse(asset.tags || '[]') as string[]
  const imageUrls = JSON.parse(asset.imageUrls || '[]') as string[]

  const categoryLabel = CATEGORY_CONFIG.find((c) => c.value === asset.category)
    ? ta(CATEGORY_CONFIG.find((c) => c.value === asset.category)!.labelKey)
    : asset.category

  const handleApply = async (dramaId: string) => {
    setApplying(true)
    try {
      await onApply(dramaId)
    } finally {
      setApplying(false)
      setShowApplyMenu(false)
    }
  }

  return (
    <motion.div whileHover={{ y: -2 }} layout>
      <Card className="group border-border/60 hover:border-primary/40 hover:shadow-[0_0_12px_oklch(0.72_0.15_75/0.15)] transition-all duration-200 py-0 gap-0 overflow-hidden">
        {/* Thumbnail */}
        <div className="relative h-32 bg-muted/40 overflow-hidden">
          {asset.thumbnail ? (
            <img
              src={asset.thumbnail}
              alt={asset.name}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <Icon className="size-10 text-muted-foreground/40" />
            </div>
          )}
          {/* Category badge */}
          <Badge
            variant="secondary"
            className="absolute top-2 left-2 text-[10px] px-1.5 py-0 bg-background/80 backdrop-blur-sm"
          >
            {categoryLabel}
          </Badge>
          {/* Visibility badge */}
          <div className="absolute top-2 right-2">
            {asset.isPublic ? (
              <Globe className="size-3.5 text-muted-foreground/60" />
            ) : (
              <Lock className="size-3.5 text-muted-foreground/60" />
            )}
          </div>
        </div>

        <CardContent className="p-3">
          {/* Name */}
          <h3
            className="text-sm font-semibold truncate cursor-pointer hover:text-primary transition-colors"
            onClick={onSelect}
          >
            {asset.name}
          </h3>

          {/* Tags */}
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1.5">
              {tags.slice(0, 3).map((tag) => (
                <Badge key={tag} variant="outline" className="text-[9px] px-1 py-0">
                  {tag}
                </Badge>
              ))}
              {tags.length > 3 && (
                <Badge variant="outline" className="text-[9px] px-1 py-0">
                  +{tags.length - 3}
                </Badge>
              )}
            </div>
          )}

          {/* Description */}
          {asset.description && (
            <p className="text-[11px] text-muted-foreground mt-1.5 line-clamp-2">
              {asset.description}
            </p>
          )}

          {/* Footer: usage count + actions */}
          <div className="flex items-center justify-between mt-2 pt-2 border-t border-border/30">
            <span className="text-[10px] text-muted-foreground flex items-center gap-1">
              <Eye className="size-3" />
              {ta('usageCount', { count: asset.usageCount })}
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                className="size-6 p-0"
                onClick={() => setShowApplyMenu(!showApplyMenu)}
                disabled={applying}
                title={ta('applyToProject')}
              >
                {applying ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  <Download className="size-3" />
                )}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="size-6 p-0 text-muted-foreground hover:text-destructive"
                onClick={onDelete}
                title={tc('delete')}
              >
                <Trash2 className="size-3" />
              </Button>
            </div>
          </div>

          {/* Apply to project dropdown */}
          {showApplyMenu && dramas.length > 0 && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="mt-2 border-t border-border/30 pt-2"
            >
              <p className="text-[10px] text-muted-foreground mb-1">{ta('applyToProjectColon')}</p>
              <div className="max-h-32 overflow-y-auto space-y-1">
                {dramas.map((drama) => (
                  <button
                    key={drama.id}
                    className="w-full text-left text-xs px-2 py-1.5 rounded hover:bg-primary/10 transition-colors truncate"
                    onClick={() => handleApply(drama.id)}
                  >
                    {drama.title}
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  )
}

// ── Asset Detail Dialog ──────────────────────────────────────

export function AssetDetailDialog({
  asset,
  open,
  onOpenChange,
  onDelete,
  onApply,
  dramas,
}: {
  asset: Asset | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onDelete: () => void
  onApply: (dramaId: string) => void
  dramas: { id: string; title: string }[]
}) {
  const ta = useTranslations('assetLibrary')
  const tc = useTranslations('common')

  if (!asset) return null

  const Icon = categoryIcon(asset.category)
  const tags = JSON.parse(asset.tags || '[]') as string[]
  const imageUrls = JSON.parse(asset.imageUrls || '[]') as string[]
  const data = JSON.parse(asset.data || '{}') as Record<string, any>

  const categoryLabel = CATEGORY_CONFIG.find((c) => c.value === asset.category)
    ? ta(CATEGORY_CONFIG.find((c) => c.value === asset.category)!.labelKey)
    : asset.category

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Icon className="size-5 text-primary" />
            {asset.name}
            <Badge variant="secondary" className="text-[10px]">
              {categoryLabel}
            </Badge>
          </DialogTitle>
          <DialogDescription>
            {ta('detailDescription')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Thumbnail */}
          {asset.thumbnail && (
            <div className="rounded-lg overflow-hidden border border-border/50">
              <img src={asset.thumbnail} alt={asset.name} className="w-full max-h-64 object-contain bg-muted/30" />
            </div>
          )}

          {/* Meta */}
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-muted-foreground">{ta('creator')}</span>
              <span>{asset.user?.name || ta('unknown')}</span>
            </div>
            <div>
              <span className="text-muted-foreground">{ta('usageCountLabel')}</span>
              <span>{asset.usageCount}</span>
            </div>
            <div>
              <span className="text-muted-foreground">{ta('visibility')}</span>
              <span className="flex items-center gap-1">
                {asset.isPublic ? <Globe className="size-3" /> : <Lock className="size-3" />}
                {asset.isPublic ? ta('public') : ta('private')}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground">{ta('subcategory')}</span>
              <span>{asset.subcategory || '—'}</span>
            </div>
          </div>

          {/* Tags */}
          {tags.length > 0 && (
            <div>
              <span className="text-xs text-muted-foreground block mb-1">{ta('tags')}</span>
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tag) => (
                  <Badge key={tag} variant="outline" className="text-[11px]">
                    {tag}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {/* Description */}
          {asset.description && (
            <div>
              <span className="text-xs text-muted-foreground block mb-1">{ta('descriptionLabel')}</span>
              <p className="text-sm leading-relaxed">{asset.description}</p>
            </div>
          )}

          {/* Image Prompt */}
          {asset.imagePrompt && (
            <div className="rounded-md bg-primary/5 border border-primary/10 px-3 py-2">
              <span className="text-[10px] font-medium text-primary/70 uppercase tracking-wide block mb-0.5">
                {ta('imagePrompt')}
              </span>
              <p className="text-xs text-foreground leading-relaxed">{asset.imagePrompt}</p>
            </div>
          )}

          {/* Category-specific data */}
          {Object.keys(data).length > 0 && (
            <div>
              <span className="text-xs text-muted-foreground block mb-1">{ta('detailedAttributes')}</span>
              <div className="rounded-md bg-muted/40 px-3 py-2 space-y-1">
                {Object.entries(data).map(([key, value]) => {
                  if (key === 'appearances' || key === 'images') return null // Skip complex nested
                  if (typeof value === 'object') return null
                  return (
                    <div key={key} className="flex gap-2 text-xs">
                      <span className="text-muted-foreground min-w-[60px]">{key}:</span>
                      <span className="text-foreground">{String(value)}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* All images */}
          {imageUrls.length > 0 && (
            <div>
              <span className="text-xs text-muted-foreground block mb-1">{ta('images', { count: imageUrls.length })}</span>
              <div className="grid grid-cols-3 gap-2">
                {imageUrls.map((url, i) => (
                  <div key={i} className="rounded-md overflow-hidden border border-border/50">
                    <img src={url} alt={`${asset.name} - ${i + 1}`} className="w-full h-20 object-cover" />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              {tc('close')}
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={onDelete}
            >
              <Trash2 className="size-3.5" />
              {tc('delete')}
            </Button>
            {dramas.length > 0 && (
              <Select onValueChange={(dramaId) => onApply(dramaId)}>
                <SelectTrigger className="w-40">
                  <SelectValue placeholder={ta('applyToProjectPlaceholder')} />
                </SelectTrigger>
                <SelectContent>
                  {dramas.map((drama) => (
                    <SelectItem key={drama.id} value={drama.id}>
                      {drama.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── Create Asset Dialog ──────────────────────────────────────

export function CreateAssetDialog({
  open,
  onOpenChange,
  onSuccess,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}) {
  const ta = useTranslations('assetLibrary')
  const tc = useTranslations('common')
  const { toast } = useToast()
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [category, setCategory] = useState('character')
  const [description, setDescription] = useState('')
  const [imagePrompt, setImagePrompt] = useState('')
  const [isPublic, setIsPublic] = useState(true)

  const handleCreate = async () => {
    if (!name.trim()) return
    setCreating(true)
    try {
      await api.assets.create({
        name: name.trim(),
        category,
        description,
        imagePrompt: imagePrompt || undefined,
        isPublic,
      })
      toast({ title: ta('createSuccess') })
      setName('')
      setCategory('character')
      setDescription('')
      setImagePrompt('')
      setIsPublic(true)
      onOpenChange(false)
      onSuccess()
    } catch (err: any) {
      toast({ title: ta('createFailed'), description: err.message, variant: 'destructive' })
    } finally {
      setCreating(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{ta('createNewAsset')}</DialogTitle>
          <DialogDescription>{ta('createAssetDescription')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label>{ta('nameRequired')} *</Label>
            <Input
              placeholder={ta('enterAssetName')}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
            />
          </div>
          <div className="space-y-2">
            <Label>{ta('categoryRequired')} *</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="character">{ta('character')}</SelectItem>
                <SelectItem value="scene">{ta('scene')}</SelectItem>
                <SelectItem value="prop">{ta('prop')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>{ta('descriptionLabel')}</Label>
            <Textarea
              placeholder={ta('descriptionPlaceholder')}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
            />
          </div>
          <div className="space-y-2">
            <Label>{ta('imagePromptLabel')}</Label>
            <Textarea
              placeholder={ta('imagePromptPlaceholder')}
              value={imagePrompt}
              onChange={(e) => setImagePrompt(e.target.value)}
              rows={2}
            />
          </div>
          <div className="flex items-center gap-3">
            <Label>{ta('visibilityLabel')}</Label>
            <Select value={isPublic ? 'public' : 'private'} onValueChange={(v) => setIsPublic(v === 'public')}>
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="public">{ta('public')}</SelectItem>
                <SelectItem value="private">{ta('private')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{tc('cancel')}</Button>
          <Button onClick={handleCreate} disabled={!name.trim() || creating}>
            {creating && <Loader2 className="size-4 animate-spin mr-2" />}
            {tc('create')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

