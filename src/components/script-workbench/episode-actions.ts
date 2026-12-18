import { api, type Novel } from '@/lib/api'
import type { ChapterInfo, EpisodeStatus, ParsedContent } from '@/components/script-workbench/types'
import type { TabKey } from '@/components/script-workbench/pipeline'
import type { WorkbenchRef, WorkbenchSetter, WorkbenchToast } from '@/components/script-workbench/action-types'

type EpisodeActionContext = {
  novel: Novel | null
  mountedRef: WorkbenchRef<boolean>
  toastRef: WorkbenchRef<WorkbenchToast>
  setNovel: WorkbenchSetter<Novel | null>
  setChapters: WorkbenchSetter<ChapterInfo[]>
  setParsedContent: WorkbenchSetter<ParsedContent>
  setEventsData: WorkbenchSetter<Array<{ chapter: string; characters: string; event: string; mainline: string; density: string; estimatedDuration: string; emotion: string }> | null>
  setEpisodes: WorkbenchSetter<EpisodeStatus[]>
  setSkeletonEdit: WorkbenchSetter<string>
  setStrategyEdit: WorkbenchSetter<string>
  setSelectedChapterIdx: WorkbenchSetter<number | null>
  setActiveTab: WorkbenchSetter<TabKey>
  setEditingSkeleton: WorkbenchSetter<boolean>
  setEditingStrategy: WorkbenchSetter<boolean>
  setSavingSkeleton: WorkbenchSetter<boolean>
  setSavingStrategy: WorkbenchSetter<boolean>
  setExpandedEpisode: WorkbenchSetter<string | null>
  setEpisodeScripts: WorkbenchSetter<Record<string, string>>
  setRegeneratingEp: WorkbenchSetter<string | null>
  setDeletingNovel: WorkbenchSetter<boolean>
  expandedEpisode: string | null
  episodeScripts: Record<string, string>
  skeletonEdit: string
  strategyEdit: string
  loadScriptStatus: () => Promise<boolean>
}

export function createEpisodeActions({
  novel, mountedRef, toastRef, setNovel, setChapters, setParsedContent, setEventsData,
  setEpisodes, setSkeletonEdit, setStrategyEdit, setSelectedChapterIdx, setActiveTab, setEditingSkeleton,
  setEditingStrategy, setSavingSkeleton, setSavingStrategy, setExpandedEpisode,
  setEpisodeScripts, setRegeneratingEp, setDeletingNovel, expandedEpisode,
  episodeScripts, skeletonEdit, strategyEdit, loadScriptStatus,
}: EpisodeActionContext) {
  const handleViewEpisodeScript = async (episodeId: string) => {
    if (expandedEpisode === episodeId) { setExpandedEpisode(null); return }
    setExpandedEpisode(episodeId)
    if (!episodeScripts[episodeId]) {
      try {
        const ep = await api.episodes.get(episodeId)
        if (mountedRef.current) {
          setEpisodeScripts((prev) => ({ ...prev, [episodeId]: ep.scriptContent || ep.rawContent || '暂无剧本内容' }))
        }
      } catch {
        if (mountedRef.current) {
          setEpisodeScripts((prev) => ({ ...prev, [episodeId]: '加载失败' }))
        }
      }
    }
  }
  const handleChapterClick = (idx: number) => {
    setSelectedChapterIdx(idx)
    setActiveTab('source')
  }

  const handleSaveSkeleton = async () => {
    if (!novel) return
    setSavingSkeleton(true)
    try {
      await api.novels.updateParsedContent(novel.id, 'skeleton', skeletonEdit)
      if (!mountedRef.current) return
      setParsedContent((prev) => ({
        ...prev,
        skeleton: skeletonEdit,
        skeletonGeneratedAt: new Date().toISOString(),
      }))
      setEditingSkeleton(false)
      toastRef.current({ title: '骨架已保存' })
    } catch (err: any) {
      if (mountedRef.current) {
        toastRef.current({ title: '保存失败', description: err.message, variant: 'destructive' })
      }
    } finally {
      if (mountedRef.current) setSavingSkeleton(false)
    }
  }
  const handleSaveStrategy = async () => {
    if (!novel) return
    setSavingStrategy(true)
    try {
      await api.novels.updateParsedContent(novel.id, 'strategy', strategyEdit)
      if (!mountedRef.current) return
      setParsedContent((prev) => ({
        ...prev,
        strategy: strategyEdit,
        strategyGeneratedAt: new Date().toISOString(),
      }))
      setEditingStrategy(false)
      toastRef.current({ title: '策略已保存' })
    } catch (err: any) {
      if (mountedRef.current) {
        toastRef.current({ title: '保存失败', description: err.message, variant: 'destructive' })
      }
    } finally {
      if (mountedRef.current) setSavingStrategy(false)
    }
  }
  const handleRegenerateEpisode = async (epId: string) => {
    setRegeneratingEp(epId)
    try {
      await api.episodes.regenerateScript(epId)
      if (!mountedRef.current) return
      setEpisodeScripts((prev) => {
        const next = { ...prev }
        delete next[epId]
        return next
      })
      toastRef.current({ title: '剧本已重新生成' })
      await loadScriptStatus()
    } catch (err: any) {
      if (mountedRef.current) {
        toastRef.current({
          title: '重新生成失败',
          description: err.message,
          variant: 'destructive',
        })
      }
    } finally {
      if (mountedRef.current) setRegeneratingEp(null)
    }
  }
  const handleDeleteNovel = async () => {
    if (!novel) return
    if (!confirm('确定删除小说？所有章节、事件、骨架、策略数据将丢失，已生成的剧本不受影响。')) return
    setDeletingNovel(true)
    try {
      await api.novels.delete(novel.id)
      if (!mountedRef.current) return
      setNovel(null)
      setChapters([])
      setParsedContent({})
      setEventsData(null)
      setEpisodes([])
      setSkeletonEdit('')
      setStrategyEdit('')
      setActiveTab('source')
      toastRef.current({ title: '小说已删除，可重新上传' })
    } catch (err: any) {
      if (mountedRef.current) {
        toastRef.current({ title: '删除失败', description: err.message, variant: 'destructive' })
      }
    } finally {
      if (mountedRef.current) setDeletingNovel(false)
    }
  }

  return {
    handleViewEpisodeScript, handleChapterClick, handleSaveSkeleton, handleSaveStrategy,
    handleRegenerateEpisode, handleDeleteNovel,
  }
}
