'use client'

import { useState, useEffect, useCallback } from 'react'
import { Template, TemplateDetail } from './types'
import { safeJsonParse } from './utils'
import { PublishTemplateDialog } from './publish-template-dialog'
import { TemplateDetailDialog } from './template-detail-dialog'
import { MarketplaceResults } from './marketplace-results'
import { useTranslations } from 'next-intl'
import { motion } from 'framer-motion'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import {
  Search,
  Star,
  Download,
  Users,
  Eye,
  ShoppingCart,
  ArrowLeft,
  Loader2,
  Crown,
  Gift,
  MessageSquare,
  Plus,
  Store,
  X,
} from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { useAppStore } from '@/lib/store'
import { UserMenu } from '@/components/user-menu'

// ── Main Component ──

export function MarketplacePage() {
  const tm = useTranslations('marketplace')
  const tc = useTranslations('common')
  const tn = useTranslations('nav')
  const navigateToProjects = useAppStore((s) => s.navigateToProjects)

  const CATEGORY_KEYS = ['', '古风', '现代', '科幻', '奇幻', '职场', '校园']
  const CATEGORY_LABEL_KEYS = ['all', 'categoryAncient', 'categoryModern', 'categoryScifi', 'categoryFantasy', 'categoryWorkplace', 'categoryCampus'] as const

  const CATEGORIES = CATEGORY_KEYS.map((key, i) => ({
    key,
    label: tm(CATEGORY_LABEL_KEYS[i]),
  }))

  const SORT_OPTIONS = [
    { key: 'featured', labelKey: 'sortFeatured' as const },
    { key: 'newest', labelKey: 'sortNewest' as const },
    { key: 'rating', labelKey: 'sortRating' as const },
    { key: 'downloads', labelKey: 'sortDownloads' as const },
    { key: 'free', labelKey: 'sortFree' as const },
  ]

  const [templates, setTemplates] = useState<Template[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [sort, setSort] = useState('featured')
  const [page, setPage] = useState(1)
  const [detailTemplate, setDetailTemplate] = useState<TemplateDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [purchasing, setPurchasing] = useState<string | null>(null)
  const [publishOpen, setPublishOpen] = useState(false)
  const [reviewRating, setReviewRating] = useState(5)
  const [reviewComment, setReviewComment] = useState('')
  const { toast } = useToast()

  const fetchTemplates = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '20',
        sort,
        ...(category && { category }),
        ...(search && { search }),
      })
      const res = await fetch(`/api/marketplace/templates?${params}`)
      const data = await res.json()
      setTemplates(data.templates || [])
      setTotal(data.total || 0)
    } catch (err) {
      toast({ title: tm('loadFailed'), description: String(err), variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }, [page, sort, category, search, toast, tm])

  useEffect(() => {
    fetchTemplates()
  }, [fetchTemplates])

  const handleViewDetail = async (id: string) => {
    setDetailLoading(true)
    setDetailTemplate(null)
    try {
      const res = await fetch(`/api/marketplace/templates/${id}`)
      const data = await res.json()
      setDetailTemplate(data.template)
    } catch (err) {
      toast({ title: tm('loadFailed'), variant: 'destructive' })
    } finally {
      setDetailLoading(false)
    }
  }

  const handlePurchase = async (id: string) => {
    setPurchasing(id)
    try {
      const res = await fetch(`/api/marketplace/templates/${id}/purchase`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok) {
        if (data.error === 'Already purchased') {
          toast({ title: tm('alreadyPurchased') })
        } else {
          throw new Error(data.error)
        }
      } else {
        toast({ title: tm('purchaseSuccess') })
      }
      fetchTemplates()
    } catch (err) {
      toast({ title: tm('purchaseFailed'), description: String(err), variant: 'destructive' })
    } finally {
      setPurchasing(null)
    }
  }

  const handleReview = async () => {
    if (!detailTemplate) return
    try {
      const res = await fetch(`/api/marketplace/templates/${detailTemplate.id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating: reviewRating, comment: reviewComment }),
      })
      if (!res.ok) throw new Error(tm('reviewFailed'))
      toast({ title: tm('reviewSubmitted') })
      setReviewComment('')
      setReviewRating(5)
      handleViewDetail(detailTemplate.id)
    } catch (err) {
      toast({ title: tm('reviewFailed'), variant: 'destructive' })
    }
  }

  return (
    <div className="flex-1 flex flex-col">
      {/* Header — same pattern as asset-library */}
      <header className="sticky top-0 z-10 border-b border-border/50 bg-background/80 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={navigateToProjects}>
              <ArrowLeft className="size-4" />
            </Button>
            <Store className="size-6 text-primary" />
            <h1 className="text-xl sm:text-2xl font-bold">{tm('title')}</h1>
            {total > 0 && (
              <Badge variant="secondary" className="text-xs">
                {tm('templateCount', { count: total })}
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" className="amber-glow" onClick={() => setPublishOpen(true)}>
              <Plus className="size-4" />
              <span className="hidden sm:inline">{tm('publishTemplate')}</span>
            </Button>
            <UserMenu />
          </div>
        </div>
      </header>

      {/* Filters — same pattern as asset-library */}
      <div className="border-b border-border/30 bg-background/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center gap-3">
          {/* Category tabs */}
          <Tabs value={category} onValueChange={(v) => { setCategory(v); setPage(1) }}>
            <TabsList className="h-8">
              {CATEGORIES.map(cat => (
                <TabsTrigger key={cat.key} value={cat.key} className="text-xs px-3">
                  {cat.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          {/* Search */}
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
            <Input
              placeholder={tm('searchPlaceholder')}
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="h-8 text-xs pl-8"
              onKeyDown={e => e.key === 'Enter' && fetchTemplates()}
            />
            {search && (
              <Button
                variant="ghost"
                size="sm"
                className="absolute right-0.5 top-1/2 -translate-y-1/2 size-6 p-0"
                onClick={() => setSearch('')}
              >
                <X className="size-3" />
              </Button>
            )}
          </div>

          {/* Sort */}
          <Select value={sort} onValueChange={setSort}>
            <SelectTrigger className="w-28 h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORT_OPTIONS.map(opt => (
                <SelectItem key={opt.key} value={opt.key}>{tm(opt.labelKey)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Content */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 py-6">
        <MarketplaceResults loading={loading} templates={templates} tm={tm} setPublishOpen={setPublishOpen} handleViewDetail={handleViewDetail} />

        {/* Pagination */}
        {total > 20 && (
          <div className="flex items-center justify-center gap-2 mt-6">
            <Button
              variant="outline"
              size="sm"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              {tc('previous')}
            </Button>
            <span className="text-xs text-muted-foreground">
              {page} / {Math.ceil(total / 20)}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= Math.ceil(total / 20)}
              onClick={() => setPage(page + 1)}
            >
              {tc('next')}
            </Button>
          </div>
        )}
      </main>

      <TemplateDetailDialog detailTemplate={detailTemplate} detailLoading={detailLoading} purchasing={purchasing} reviewRating={reviewRating} reviewComment={reviewComment} setDetailTemplate={setDetailTemplate} setReviewRating={setReviewRating} setReviewComment={setReviewComment} handlePurchase={handlePurchase} handleReview={handleReview} tm={tm} />
      <PublishTemplateDialog open={publishOpen} onOpenChange={setPublishOpen} onPublished={fetchTemplates} />
    </div>
  )
}
