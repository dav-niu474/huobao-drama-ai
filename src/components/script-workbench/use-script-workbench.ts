'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { PIPELINE_STEPS, type TabKey } from '@/components/script-workbench/pipeline'
import type { ChapterInfo, EpisodeStatus, ParsedContent } from '@/components/script-workbench/types'
import { GENERIC_TITLE_PATTERNS, useChapterTitles } from '@/components/script-workbench/use-chapter-titles'
import { createSourceActions } from '@/components/script-workbench/source-actions'
import { createGenerationActions } from '@/components/script-workbench/generation-actions'
import { createEpisodeActions } from '@/components/script-workbench/episode-actions'
import { useAppStore } from '@/lib/store'
import { api, type Novel } from '@/lib/api'
import { useToast } from '@/hooks/use-toast'
import { Sparkles } from 'lucide-react'
export function useScriptWorkbench() {
  const selectedDramaId = useAppStore((s) => s.selectedDramaId)
  const navigateToProject = useAppStore((s) => s.navigateToProject)
  const navigateToEpisode = useAppStore((s) => s.navigateToEpisode)
  const currentDrama = useAppStore((s) => s.currentDrama)
  const { toast } = useToast()
  const toastRef = useRef(toast)
  useEffect(() => { toastRef.current = toast }, [toast])
  const [novel, setNovel] = useState<Novel | null>(null)
  const [chapters, setChapters] = useState<ChapterInfo[]>([])
  const [parsedContent, setParsedContent] = useState<ParsedContent>({})
  const [episodes, setEpisodes] = useState<EpisodeStatus[]>([])
  const [dataReady, setDataReady] = useState(false)
  const [leftOpen, setLeftOpen] = useState(true)
  const [selectedChapterIdx, setSelectedChapterIdx] = useState<number | null>(null)
  const [activeTab, setActiveTab] = useState<TabKey>('source')
  const [generatingSkeleton, setGeneratingSkeleton] = useState(false)
  const [generatingStrategy, setGeneratingStrategy] = useState(false)
  const [generatingScripts, setGeneratingScripts] = useState(false)
  const [generationProgress, setGenerationProgress] = useState(0)
  const [episodeCount, setEpisodeCount] = useState(5) // default 5 episodes
  const [episodeRangeStart, setEpisodeRangeStart] = useState(1)
  const [episodeRangeEnd, setEpisodeRangeEnd] = useState(10)
  const [targetDuration, setTargetDuration] = useState<string>('120s')
  const [genreStyle, setGenreStyle] = useState<string>('')
  const [targetPlatform, setTargetPlatform] = useState<string>('')
  const [extractingEvents, setExtractingEvents] = useState(false)
  const [eventsData, setEventsData] = useState<Array<{ chapter: string; characters: string; event: string; mainline: string; density: string; estimatedDuration: string; emotion: string }> | null>(null)
  const [uploading, setUploading] = useState(false)
  const [parsing, setParsing] = useState(false)
  const [parseProgress, setParseProgress] = useState({ current: 0, total: 0, message: '' })
  const [reparsing, setReparsing] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [inputMode, setInputMode] = useState<'upload' | 'paste'>('upload')
  const [pastedText, setPastedText] = useState('')
  const [pastedTitle, setPastedTitle] = useState('')
  const [submittingPaste, setSubmittingPaste] = useState(false)
  const [skeletonEdit, setSkeletonEdit] = useState('')
  const [strategyEdit, setStrategyEdit] = useState('')
  const [editingSkeleton, setEditingSkeleton] = useState(false)
  const [editingStrategy, setEditingStrategy] = useState(false)
  const [expandedEpisode, setExpandedEpisode] = useState<string | null>(null)
  const [episodeScripts, setEpisodeScripts] = useState<Record<string, string>>({})
  const [chapterSearch, setChapterSearch] = useState('')
  const [deletingNovel, setDeletingNovel] = useState(false)
  const [regeneratingEp, setRegeneratingEp] = useState<string | null>(null)
  const [savingSkeleton, setSavingSkeleton] = useState(false)
  const [savingStrategy, setSavingStrategy] = useState(false)
  const mountedRef = useRef(true)
  const selectedDramaIdRef = useRef(selectedDramaId)
  const novelIdRef = useRef<string | null>(null)
  useEffect(() => { selectedDramaIdRef.current = selectedDramaId }, [selectedDramaId])
  useEffect(() => { novelIdRef.current = novel?.id ?? null }, [novel?.id])
  useEffect(() => {
    mountedRef.current = true
    return () => { mountedRef.current = false }
  }, [])
  const isGenerating = generatingSkeleton || generatingStrategy || generatingScripts
  const selectedChapter = selectedChapterIdx !== null ? chapters[selectedChapterIdx] : null
  const completedEpisodes = episodes.filter((ep) => ep.scriptStatus === 'completed').length
  const totalEpisodes = episodes.length || 0
  const progressPercent = totalEpisodes > 0 ? Math.round((completedEpisodes / totalEpisodes) * 100) : 0
  const { cleanChapterTitle, displayChapters, filteredChapters, getEpisodeDisplayTitle } = useChapterTitles(chapters, chapterSearch)
  const loadNovelData = useCallback(async () => {
    const dramaId = selectedDramaIdRef.current
    if (!dramaId) return false
    try {
      const res = await fetch(`/api/novels?dramaId=${dramaId}`)
      if (!res.ok || !mountedRef.current) return false
      const data = await res.json()
      if (!data || !mountedRef.current) return false
      setNovel(data)
      const rawChapters: ChapterInfo[] = data.chapters || []
      setChapters(rawChapters)
      try {
        const pc = JSON.parse(data.parsedContent || '{}')
        setParsedContent(pc)
        if (pc.skeleton) setSkeletonEdit(pc.skeleton)
        if (pc.strategy) setStrategyEdit(pc.strategy)
        if (Array.isArray(pc.events)) setEventsData(pc.events)
        const groupErrors = Object.entries(pc as Record<string, unknown>)
          .filter(([k]) => k.startsWith('group_'))
          .map(([, v]) => (v as Record<string, unknown>)?.error)
          .filter(Boolean) as string[]
        if (groupErrors.length > 0 && !pc.skeleton) {
          toastRef.current({
            title: '小说解析失败',
            description: groupErrors[0]?.slice(0, 100) || '请检查 AI 配置',
            variant: 'destructive',
          })
        }
      } catch { /* ignore */ }
      return true
    } catch {
      return false
    }
  }, [])
  const loadScriptStatus = useCallback(async () => {
    const dramaId = selectedDramaIdRef.current
    if (!dramaId) return false
    try {
      const status = await api.dramas.getScriptStatus(dramaId)
      if (!mountedRef.current) return false
      setEpisodes(status.episodes)
      if (status.episodes.length > 0) {
        setEpisodeRangeEnd(Math.max(...status.episodes.map((e) => e.episodeNumber)))
      }
      return true
    } catch {
      return false
    }
  }, [])
  const loadedDramaIdRef = useRef<string | null>(null)
  useEffect(() => {
    if (!selectedDramaId) return
    if (loadedDramaIdRef.current === selectedDramaId) return
    loadedDramaIdRef.current = selectedDramaId
    let cancelled = false
    setDataReady(false)
    ;(async () => {
      await loadNovelData()
      if (cancelled || !mountedRef.current) return
      await loadScriptStatus()
      if (!cancelled && mountedRef.current) {
        setDataReady(true)
      }
    })()
    return () => { cancelled = true }
  }, [selectedDramaId, loadNovelData, loadScriptStatus])
  useEffect(() => {
    if (!parsing) return
    const poll = async () => {
      const nid = novelIdRef.current
      if (!nid || !mountedRef.current) return
      try {
        const status = await api.novels.parseStatus(nid)
        if (!mountedRef.current) return
        setParseProgress({ current: status.current, total: status.total, message: status.message })
        if (status.status === 'parsed') {
          setParsing(false)
          await loadNovelData()
          toastRef.current({ title: '小说解析完成' })
        } else if (status.status === 'failed') {
          setParsing(false)
          toastRef.current({ title: '小说解析失败', variant: 'destructive' })
        }
      } catch { /* ignore */ }
    }
    const interval = setInterval(poll, 3000)
    return () => clearInterval(interval)
  }, [parsing, loadNovelData])
  const { handleFileUpload, handleFileSelect, handlePasteSubmit, handleReparse, handleExtractEvents } = createSourceActions({
    selectedDramaIdRef, novelIdRef, mountedRef, toastRef, setNovel, setChapters,
    setParsedContent, setEventsData, setSkeletonEdit, setStrategyEdit, setSelectedChapterIdx,
    setUploading, setSubmittingPaste, setReparsing, setExtractingEvents, pastedText, pastedTitle,
    episodeRangeStart, episodeRangeEnd,
  })
  const { handleGenerateSkeleton, handleGenerateStrategy, handleGenerateScripts, handleGenerateAll } = createGenerationActions({
    selectedDramaIdRef, novelIdRef, mountedRef, toastRef, setGeneratingSkeleton,
    setGeneratingStrategy, setGeneratingScripts, setGenerationProgress, setParsedContent,
    setSkeletonEdit, setStrategyEdit, setActiveTab, loadScriptStatus, editingSkeleton,
    skeletonEdit, editingStrategy, strategyEdit, parsedContent, episodeRangeStart,
    episodeRangeEnd, episodeCount, targetDuration, genreStyle, targetPlatform,
  })

  const handlePrevStep = () => {
    const idx = PIPELINE_STEPS.findIndex((s) => s.key === activeTab)
    if (idx > 0) setActiveTab(PIPELINE_STEPS[idx - 1].key)
  }
  const canAdvance = (() => {
    switch (activeTab) {
      case 'source': return !!(novel && chapters.length > 0)
      case 'config': return !!(novel && episodeCount > 0)
      case 'scripts': return episodes.length > 0 && episodes.every((ep) => ep.scriptStatus === 'completed')
      default: return false
    }
  })()
  const handleNextStep = () => {
    if (!canAdvance) return
    const idx = PIPELINE_STEPS.findIndex((s) => s.key === activeTab)
    if (idx >= 0 && idx < PIPELINE_STEPS.length - 1) {
      setActiveTab(PIPELINE_STEPS[idx + 1].key)
    }
  }
  const stepPrimaryAction = (() => {
    switch (activeTab) {
      case 'source':
        return null // Upload happens in-content
      case 'config':
        return {
          label: '一键生成剧本',
          onClick: handleGenerateAll,
          Icon: Sparkles,
          disabled: !novel || isGenerating,
        }
      case 'scripts':
        return null // Episodes are listed, "进入制作" per episode
      default:
        return null
    }
  })()
  const { handleViewEpisodeScript, handleChapterClick, handleSaveSkeleton, handleSaveStrategy, handleRegenerateEpisode, handleDeleteNovel } = createEpisodeActions({
    novel, mountedRef, toastRef, setNovel, setChapters, setParsedContent, setEventsData,
    setEpisodes, setSkeletonEdit, setStrategyEdit, setSelectedChapterIdx, setActiveTab, setEditingSkeleton,
    setEditingStrategy, setSavingSkeleton, setSavingStrategy, setExpandedEpisode,
    setEpisodeScripts, setRegeneratingEp, setDeletingNovel, expandedEpisode, episodeScripts,
    skeletonEdit, strategyEdit, loadScriptStatus,
  })


  return {
    novel, setNovel, chapters, setChapters, parsedContent, setParsedContent, episodes, setEpisodes, dataReady, setDataReady, leftOpen, setLeftOpen, selectedChapterIdx, setSelectedChapterIdx, activeTab, setActiveTab, generatingSkeleton, setGeneratingSkeleton, generatingStrategy, setGeneratingStrategy, generatingScripts, setGeneratingScripts, generationProgress, setGenerationProgress, episodeCount, setEpisodeCount, episodeRangeStart, setEpisodeRangeStart, episodeRangeEnd, setEpisodeRangeEnd, targetDuration, setTargetDuration, genreStyle, setGenreStyle, targetPlatform, setTargetPlatform, extractingEvents, setExtractingEvents, eventsData, setEventsData, uploading, setUploading, parsing, setParsing, parseProgress, setParseProgress, reparsing, setReparsing, inputMode, setInputMode, pastedText, setPastedText, pastedTitle, setPastedTitle, submittingPaste, setSubmittingPaste, skeletonEdit, setSkeletonEdit, strategyEdit, setStrategyEdit, editingSkeleton, setEditingSkeleton, editingStrategy, setEditingStrategy, expandedEpisode, setExpandedEpisode, episodeScripts, setEpisodeScripts, chapterSearch, setChapterSearch, deletingNovel, setDeletingNovel, regeneratingEp, setRegeneratingEp, savingSkeleton, setSavingSkeleton, savingStrategy, setSavingStrategy, selectedDramaId, navigateToProject, navigateToEpisode, currentDrama, toastRef, fileInputRef, mountedRef, selectedDramaIdRef, novelIdRef, isGenerating, selectedChapter, completedEpisodes, totalEpisodes, progressPercent, GENERIC_TITLE_PATTERNS, cleanChapterTitle, displayChapters, filteredChapters, getEpisodeDisplayTitle, loadNovelData, loadScriptStatus, loadedDramaIdRef, handleFileUpload, handleFileSelect, handlePasteSubmit, handleReparse, handleExtractEvents, handleGenerateSkeleton, handleGenerateStrategy, handleGenerateScripts, handleGenerateAll, handleViewEpisodeScript, handleChapterClick, handlePrevStep, canAdvance, handleNextStep, stepPrimaryAction, handleSaveSkeleton, handleSaveStrategy, handleRegenerateEpisode, handleDeleteNovel, toast
  }
}
