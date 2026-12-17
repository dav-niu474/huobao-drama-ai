'use client'

import { useCallback, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { useAppStore, type Asset } from '@/lib/store'
import { api } from '@/lib/api'
import { useToast } from '@/hooks/use-toast'

export function useAssetLibrary() {
  const ta = useTranslations('assetLibrary')
  const { dramas } = useAppStore()
  const { toast } = useToast()

  const [assets, setAssets] = useState<Asset[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [category, setCategory] = useState<string>('all')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [deleteTarget, setDeleteTarget] = useState<Asset | null>(null)

  const [deleting, setDeleting] = useState(false)
  const [applying, setApplying] = useState<string | null>(null)

  // Drama list for apply dropdown
  const dramaList = dramas.map((d) => ({ id: d.id, title: d.title }))

  // Fetch assets
  const fetchAssets = useCallback(async () => {
    setLoading(true)
    try {
      const result = await api.assets.list({
        category: category !== 'all' ? category : undefined,
        search: search || undefined,
        page,
        limit: 20,
      })
      setAssets(result.assets)
      setTotal(result.total)
    } catch (err: any) {
      toast({ title: ta('loadFailed'), description: err.message, variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }, [category, search, page, toast, ta])

  useEffect(() => {
    fetchAssets()
  }, [fetchAssets])

  // Reset page on filter change
  useEffect(() => {
    setPage(1)
  }, [category, search])

  // Handle apply asset to drama
  const handleApply = async (assetId: string, dramaId: string) => {
    setApplying(assetId)
    try {
      const result = await api.assets.apply(assetId, dramaId)
      toast({
        title: ta('applySuccess'),
        description: ta('applySuccessDesc', { name: result.assetName }),
      })
    } catch (err: any) {
      toast({ title: ta('applyFailed'), description: err.message, variant: 'destructive' })
    } finally {
      setApplying(null)
    }
  }

  // Handle delete
  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.assets.delete(deleteTarget.id)
      toast({ title: ta('assetDeleted') })
      setDeleteTarget(null)
      fetchAssets()
    } catch (err: any) {
      toast({ title: ta('deleteFailed'), description: err.message, variant: 'destructive' })
    } finally {
      setDeleting(false)
    }
  }

  return { assets, total, loading, category, setCategory, search, setSearch, page, setPage, fetchAssets, handleApply, handleDelete, dramaList, deleting, deleteTarget, setDeleteTarget }
}
