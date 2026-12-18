'use client'
import { useEffect, useState, useCallback, useMemo } from 'react'
import { useTranslations } from 'next-intl'
import { useAppStore, type Drama } from '@/lib/store'
import { api } from '@/lib/api'
import { normalizeModelSelection, resolveModelSelectionDefaults } from '@/lib/provider-models'
import { useToast } from '@/hooks/use-toast'
import { usePermissions } from '@/hooks/use-permissions'
import { computeCardProgress } from './shared'

export function useProjectList() {
const { dramas, setDramas, navigateToProject, navigateToSeries, navigateToEpisode, navigateToSettings, setLoading, loading } = useAppStore()
  const { toast } = useToast()
  const perms = usePermissions()
  const tc = useTranslations('common')
  const tp = useTranslations('project')
  const tn = useTranslations('nav')

  // create dialog — 3-step wizard state
  const [createOpen, setCreateOpen] = useState(false)
  const [createStep, setCreateStep] = useState(0) // 0=basics, 1=models, 2=style
  const [newProjectName, setNewProjectName] = useState('')
  const [contentMode, setContentMode] = useState<'drama' | 'narration' | 'ad'>('drama')
  const [aspectRatio, setAspectRatio] = useState<'9:16' | '16:9'>('9:16')
  const [totalEpisodes, setTotalEpisodes] = useState(5)
  const [episodeDuration, setEpisodeDuration] = useState('120s')
  const [newGenre, setNewGenre] = useState('都市')
  const [newStyle, setNewStyle] = useState('realistic')
  const [targetPlatform, setTargetPlatform] = useState('douyin')
  // model selections
  const [modelLlm, setModelLlm] = useState('')
  const [modelImage, setModelImage] = useState('')
  const [modelVideo, setModelVideo] = useState('')
  const [modelTts, setModelTts] = useState('')
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    if (!createOpen) return
    const store = useAppStore.getState()
    store.hydrateWorkspaceModels()
    const configured = useAppStore.getState().workspaceModels
    let active = true
    Promise.all([api.settings.get(), api.userProvider.get()]).then(([globalData, userData]) => {
      if (!active) return
      const records = [...Object.values(globalData.providers).flat(), ...Object.values(userData.providers).flat()]
      const defaults = resolveModelSelectionDefaults(records, configured)
      setModelLlm(defaults.llm || '')
      setModelImage(defaults.image || '')
      setModelVideo(defaults.video || '')
      setModelTts(defaults.tts || '')
    }).catch(() => {
      if (!active) return
      setModelLlm(configured.llm)
      setModelImage(configured.image)
      setModelVideo(configured.video)
      setModelTts(configured.tts)
    })
    return () => { active = false }
  }, [createOpen])

  // upload dialog
  const [uploadOpen, setUploadOpen] = useState(false)

  // delete dialog
  const [deleteTarget, setDeleteTarget] = useState<Drama | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [genreFilter, setGenreFilter] = useState('all')
  const [sortBy, setSortBy] = useState<'updatedAt' | 'createdAt' | 'progress' | 'cost'>('updatedAt')
  const genreOptions = useMemo<string[]>(() => Array.from(new Set(dramas.map((d) => d.genre).filter(Boolean))), [dramas])
  const visibleDramas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const list = dramas.filter((d) => (!q || d.title.toLowerCase().includes(q) || (d.description || '').toLowerCase().includes(q)) && (genreFilter === 'all' || d.genre === genreFilter))
    return [...list].sort((a, b) => {
      if (sortBy === 'createdAt') return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      if (sortBy === 'progress') return computeCardProgress(b).overallPercent - computeCardProgress(a).overallPercent
      if (sortBy === 'cost') return (b.progress?.costCredits ?? 0) - (a.progress?.costCredits ?? 0)
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    })
  }, [dramas, searchQuery, genreFilter, sortBy])

  // fetch dramas
  const fetchDramas = useCallback(async () => {
    setLoading(true)
    try {
      // Ensure database is initialized before fetching
      await api.init()
      const list = await api.dramas.list()
      setDramas(list)
    } catch (err) {
      toast({ title: tp('loadFailed'), description: String(err), variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }, [setDramas, setLoading, toast])

  useEffect(() => {
    fetchDramas()
  }, [fetchDramas])

  // reset wizard fields to defaults
  const resetWizard = useCallback(() => {
    setCreateStep(0)
    setNewProjectName('')
    setContentMode('drama')
    setAspectRatio('9:16')
    setTotalEpisodes(5)
    setEpisodeDuration('120s')
    setNewGenre('都市')
    setNewStyle('realistic')
    setTargetPlatform('douyin')
    setModelLlm('')
    setModelImage('')
    setModelVideo('')
    setModelTts('')
  }, [])

  // create project
  const handleCreate = async () => {
    if (!newProjectName.trim()) return
    // Check project limit
    if (!perms.canCreateProject(dramas.length)) {
      toast({
        title: tp('projectLimitReached'),
        description: tp('projectLimitDescription', { max: perms.maxProjects }),
        variant: 'destructive',
      })
      return
    }
    setCreating(true)
    try {
      const result = await api.dramas.create({
        title: newProjectName.trim(),
        genre: newGenre,
        style: newStyle,
        totalEpisodes,
      })
      const dramaId = result.id

      // Persist project config — models + metadata are stored in defaultLockedConfig as JSON.
      // Existing consumers only read llm/image/video/tts, so extra keys are forward-compatible.
      const lockedConfig: Record<string, string> = {}
      const [globalData, userData] = await Promise.all([api.settings.get(), api.userProvider.get()])
      const records = [...Object.values(globalData.providers).flat(), ...Object.values(userData.providers).flat()]
      const selectedModels = { llm: modelLlm, image: modelImage, video: modelVideo, tts: modelTts }
      for (const [category, value] of Object.entries(selectedModels)) {
        if (!value) continue
        const normalized = normalizeModelSelection(value, records, category as 'llm' | 'image' | 'video' | 'tts')
        if (!normalized?.includes('::')) throw new Error(`无法确认${category}模型「${value}」所属供应商，请前往设置 → Models 重新选择。`)
        lockedConfig[category] = normalized
      }
      const projectMeta: Record<string, unknown> = {
        ...lockedConfig,
        contentMode,
        aspectRatio,
        episodeDuration,
        targetPlatform,
      }
      try {
        await api.dramas.update(dramaId, {
          totalEpisodes,
          defaultLockedConfig: JSON.stringify(projectMeta),
        })
      } catch {
        // Non-fatal — the drama is already created; the user can configure later.
      }

      // Auto-create the first episode so the user lands directly in the pipeline.
      let episodeId: string | undefined
      try {
        const ep = await api.episodes.create(dramaId, { title: tp('firstEpisodeTitle') })
        episodeId = ep.id
      } catch {
        // If episode creation fails, fall back to existing project-detail view.
      }

      toast({ title: tp('createSuccess') })
      setCreateOpen(false)
      resetWizard()

      // Always navigate directly to episode workspace (pipeline production)
      // — skip project detail page entirely
      if (episodeId) {
        navigateToEpisode(dramaId, episodeId)
      } else {
        // If episode creation failed, go to project detail as fallback
        navigateToProject(dramaId)
      }
    } catch (err) {
      toast({ title: tp('createFailed'), description: String(err), variant: 'destructive' })
    } finally {
      setCreating(false)
    }
  }

  // delete project
  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.dramas.delete(deleteTarget.id)
      toast({ title: tp('projectDeleted') })
      setDeleteTarget(null)
      fetchDramas()
    } catch (err) {
      toast({ title: tp('deleteFailed'), description: String(err), variant: 'destructive' })
    } finally {
      setDeleting(false)
    }
  }

  return { dramas, navigateToProject, navigateToSeries, navigateToEpisode, navigateToSettings, loading, tc, tp, tn, createOpen, setCreateOpen, createStep, setCreateStep, newProjectName, setNewProjectName, contentMode, setContentMode, aspectRatio, setAspectRatio, totalEpisodes, setTotalEpisodes, episodeDuration, setEpisodeDuration, newGenre, setNewGenre, newStyle, setNewStyle, targetPlatform, setTargetPlatform, modelLlm, setModelLlm, modelImage, setModelImage, modelVideo, setModelVideo, modelTts, setModelTts, creating, uploadOpen, setUploadOpen, deleteTarget, setDeleteTarget, deleting, searchQuery, setSearchQuery, genreFilter, setGenreFilter, sortBy, setSortBy, genreOptions, visibleDramas, fetchDramas, resetWizard, handleCreate, handleDelete, perms }
}
