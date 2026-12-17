import { useEffect, useState, useCallback } from 'react'
import { useTranslations } from 'next-intl'
import { useAppStore } from '@/lib/store'
import { useToast } from '@/hooks/use-toast'
import type { ConsistencyResult, SeriesData } from './types'

export function useSeriesPanel() {
  const { navigateToProjects } = useAppStore()
  const { toast } = useToast()
  const t = useTranslations('series')
  const tc = useTranslations('common')
  const tn = useTranslations('nav')

  const [seriesList, setSeriesList] = useState<SeriesData[]>([])
  const [selectedSeries, setSelectedSeries] = useState<SeriesData | null>(null)
  const [loading, setLoading] = useState(true)

  // Create/Edit dialog
  const [editOpen, setEditOpen] = useState(false)
  const [editMode, setEditMode] = useState<'create' | 'edit'>('create')
  const [editTitle, setEditTitle] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editWorldDoc, setEditWorldDoc] = useState('')
  const [saving, setSaving] = useState(false)

  // Delete dialog
  const [deleteTarget, setDeleteTarget] = useState<SeriesData | null>(null)
  const [deleting, setDeleting] = useState(false)

  // Add drama dialog
  const [addDramaOpen, setAddDramaOpen] = useState(false)
  const [availableDramas, setAvailableDramas] = useState<any[]>([])
  const [selectedDramaId, setSelectedDramaId] = useState('')
  const [addDramaRole, setAddDramaRole] = useState('main')
  const [addingDrama, setAddingDrama] = useState(false)
  const [searchDrama, setSearchDrama] = useState('')

  // Consistency check
  const [consistencyResult, setConsistencyResult] = useState<ConsistencyResult | null>(null)
  const [checkingConsistency, setCheckingConsistency] = useState(false)

  // World building edit
  const [editingWorldDoc, setEditingWorldDoc] = useState(false)
  const [worldDocValue, setWorldDocValue] = useState('')
  const [savingWorldDoc, setSavingWorldDoc] = useState(false)

  // Fetch series list
  const fetchSeries = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/series')
      if (!res.ok) throw new Error('Failed to fetch series')
      const data = await res.json()
      setSeriesList(data)
    } catch (err) {
      toast({ title: tc('error'), description: String(err), variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }, [toast, tc])

  useEffect(() => {
    fetchSeries()
  }, [fetchSeries])

  // Fetch single series detail
  const fetchSeriesDetail = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/series/${id}`)
      if (!res.ok) throw new Error('Failed to fetch series detail')
      const data = await res.json()
      setSelectedSeries(data)
    } catch (err) {
      toast({ title: tc('error'), description: String(err), variant: 'destructive' })
    }
  }, [toast, tc])

  // Create series
  const handleCreate = () => {
    setEditMode('create')
    setEditTitle('')
    setEditDescription('')
    setEditWorldDoc('')
    setEditOpen(true)
  }

  const handleSave = async () => {
    if (!editTitle.trim()) return
    setSaving(true)
    try {
      if (editMode === 'create') {
        const res = await fetch('/api/series', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: editTitle.trim(), description: editDescription, worldBuildingDoc: editWorldDoc }),
        })
        if (!res.ok) throw new Error('Create failed')
        toast({ title: tc('success') })
      } else if (selectedSeries) {
        const res = await fetch(`/api/series/${selectedSeries.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: editTitle.trim(), description: editDescription }),
        })
        if (!res.ok) throw new Error('Update failed')
        toast({ title: tc('success') })
      }
      setEditOpen(false)
      fetchSeries()
      if (selectedSeries) fetchSeriesDetail(selectedSeries.id)
    } catch (err) {
      toast({ title: tc('error'), description: String(err), variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  // Edit series
  const handleEdit = (series: SeriesData) => {
    setEditMode('edit')
    setEditTitle(series.title)
    setEditDescription(series.description)
    setEditWorldDoc(series.worldBuildingDoc)
    setEditOpen(true)
  }

  // Delete series
  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      const res = await fetch(`/api/series/${deleteTarget.id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error('Delete failed')
      toast({ title: tc('success') })
      setDeleteTarget(null)
      if (selectedSeries?.id === deleteTarget.id) setSelectedSeries(null)
      fetchSeries()
    } catch (err) {
      toast({ title: tc('error'), description: String(err), variant: 'destructive' })
    } finally {
      setDeleting(false)
    }
  }

  // Add drama to series
  const handleOpenAddDrama = async () => {
    if (!selectedSeries) return
    setAddDramaOpen(true)
    setSelectedDramaId('')
    setAddDramaRole('main')
    setSearchDrama('')
    try {
      const res = await fetch('/api/dramas')
      if (!res.ok) throw new Error('Failed to fetch dramas')
      const data = await res.json()
      // Filter out dramas already in this series
      const memberIds = new Set(selectedSeries.members.map((m) => m.dramaId))
      setAvailableDramas((data.dramas || data).filter((d: any) => !memberIds.has(d.id)))
    } catch (err) {
      toast({ title: tc('error'), description: String(err), variant: 'destructive' })
    }
  }

  const handleAddDrama = async () => {
    if (!selectedSeries || !selectedDramaId) return
    setAddingDrama(true)
    try {
      const res = await fetch(`/api/series/${selectedSeries.id}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dramaId: selectedDramaId, role: addDramaRole }),
      })
      if (!res.ok) throw new Error('Add drama failed')
      toast({ title: tc('success') })
      setAddDramaOpen(false)
      fetchSeriesDetail(selectedSeries.id)
      fetchSeries()
    } catch (err) {
      toast({ title: tc('error'), description: String(err), variant: 'destructive' })
    } finally {
      setAddingDrama(false)
    }
  }

  // Remove drama from series
  const handleRemoveDrama = async (dramaId: string) => {
    if (!selectedSeries) return
    try {
      const res = await fetch(`/api/series/${selectedSeries.id}/members/${dramaId}`, {
        method: 'DELETE',
      })
      if (!res.ok) throw new Error('Remove failed')
      toast({ title: tc('success') })
      fetchSeriesDetail(selectedSeries.id)
      fetchSeries()
    } catch (err) {
      toast({ title: tc('error'), description: String(err), variant: 'destructive' })
    }
  }

  // Consistency check
  const handleConsistencyCheck = async () => {
    if (!selectedSeries) return
    setCheckingConsistency(true)
    setConsistencyResult(null)
    try {
      const res = await fetch(`/api/series/${selectedSeries.id}/consistency`)
      if (!res.ok) throw new Error('Check failed')
      const data = await res.json()
      setConsistencyResult(data)
    } catch (err) {
      toast({ title: tc('error'), description: String(err), variant: 'destructive' })
    } finally {
      setCheckingConsistency(false)
    }
  }

  // World building doc save
  const handleSaveWorldDoc = async () => {
    if (!selectedSeries) return
    setSavingWorldDoc(true)
    try {
      const res = await fetch(`/api/series/${selectedSeries.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ worldBuildingDoc: worldDocValue }),
      })
      if (!res.ok) throw new Error('Save failed')
      toast({ title: tc('success') })
      setEditingWorldDoc(false)
      fetchSeriesDetail(selectedSeries.id)
    } catch (err) {
      toast({ title: tc('error'), description: String(err), variant: 'destructive' })
    } finally {
      setSavingWorldDoc(false)
    }
  }

  return {
    navigateToProjects, t, tc, tn, seriesList, selectedSeries, setSelectedSeries, loading,
    editOpen, setEditOpen, editMode, editTitle, setEditTitle, editDescription, setEditDescription,
    editWorldDoc, setEditWorldDoc, saving, deleteTarget, setDeleteTarget, deleting, addDramaOpen,
    setAddDramaOpen, availableDramas, selectedDramaId, setSelectedDramaId, addDramaRole,
    setAddDramaRole, addingDrama, searchDrama, setSearchDrama, consistencyResult, setConsistencyResult, checkingConsistency,
    editingWorldDoc, setEditingWorldDoc, worldDocValue, setWorldDocValue, savingWorldDoc,
    fetchSeries, fetchSeriesDetail, handleCreate, handleSave, handleEdit, handleDelete,
    handleOpenAddDrama, handleAddDrama, handleRemoveDrama, handleConsistencyCheck, handleSaveWorldDoc,
  }
}

export type SeriesPanelState = ReturnType<typeof useSeriesPanel>
