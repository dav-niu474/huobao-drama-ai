import { api } from '@/lib/api'
import { useAppStore } from '@/lib/store'
import type { ParsedContent } from '@/components/script-workbench/types'
import type { TabKey } from '@/components/script-workbench/pipeline'
import type { WorkbenchRef, WorkbenchSetter, WorkbenchToast } from '@/components/script-workbench/action-types'

type GenerationActionContext = {
  selectedDramaIdRef: WorkbenchRef<string | null>
  novelIdRef: WorkbenchRef<string | null>
  mountedRef: WorkbenchRef<boolean>
  toastRef: WorkbenchRef<WorkbenchToast>
  setGeneratingSkeleton: WorkbenchSetter<boolean>
  setGeneratingStrategy: WorkbenchSetter<boolean>
  setGeneratingScripts: WorkbenchSetter<boolean>
  setGenerationProgress: WorkbenchSetter<number>
  setParsedContent: WorkbenchSetter<ParsedContent>
  setSkeletonEdit: WorkbenchSetter<string>
  setStrategyEdit: WorkbenchSetter<string>
  setActiveTab: WorkbenchSetter<TabKey>
  loadScriptStatus: () => Promise<boolean>
  editingSkeleton: boolean
  skeletonEdit: string
  editingStrategy: boolean
  strategyEdit: string
  parsedContent: ParsedContent
  episodeRangeStart: number
  episodeRangeEnd: number
  episodeCount: number
  targetDuration: string
  genreStyle: string
  targetPlatform: string
}

export function createGenerationActions({
  selectedDramaIdRef, novelIdRef, mountedRef, toastRef, setGeneratingSkeleton,
  setGeneratingStrategy, setGeneratingScripts, setGenerationProgress, setParsedContent,
  setSkeletonEdit, setStrategyEdit, setActiveTab, loadScriptStatus, editingSkeleton,
  skeletonEdit, editingStrategy, strategyEdit, parsedContent, episodeRangeStart,
  episodeRangeEnd, episodeCount, targetDuration, genreStyle, targetPlatform,
}: GenerationActionContext) {
  const handleGenerateSkeleton = async () => {
    const dramaId = selectedDramaIdRef.current
    if (!dramaId) return
    setGeneratingSkeleton(true)
    setGenerationProgress(30)
    try {
      const result = await api.dramas.generateSkeleton(dramaId)
      if (!mountedRef.current) return
      setParsedContent((prev) => ({ ...prev, skeleton: result.skeleton, skeletonGeneratedAt: new Date().toISOString() }))
      setSkeletonEdit(result.skeleton)
      setGenerationProgress(100)
      toastRef.current({ title: '故事骨架生成完成' })
      setActiveTab('config') // skeleton tab merged into config
    } catch (err: any) {
      if (mountedRef.current) {
        toastRef.current({ title: '骨架生成失败', description: err.message, variant: 'destructive' })
      }
    } finally {
      if (mountedRef.current) {
        setGeneratingSkeleton(false)
        setGenerationProgress(0)
      }
    }
  }
  const handleGenerateStrategy = async () => {
    const dramaId = selectedDramaIdRef.current
    if (!dramaId) return
    setGeneratingStrategy(true)
    setGenerationProgress(30)
    try {
      const skeletonContent = editingSkeleton ? skeletonEdit : (parsedContent.skeleton || '')
      const result = await api.dramas.generateStrategy(dramaId, skeletonContent)
      if (!mountedRef.current) return
      setParsedContent((prev) => ({ ...prev, strategy: result.strategy, strategyGeneratedAt: new Date().toISOString() }))
      setStrategyEdit(result.strategy)
      setGenerationProgress(100)
      toastRef.current({ title: '改编策略生成完成' })
      setActiveTab('config') // strategy tab merged into config
    } catch (err: any) {
      if (mountedRef.current) {
        toastRef.current({ title: '策略生成失败', description: err.message, variant: 'destructive' })
      }
    } finally {
      if (mountedRef.current) {
        setGeneratingStrategy(false)
        setGenerationProgress(0)
      }
    }
  }
  const handleGenerateScripts = async () => {
    const dramaId = selectedDramaIdRef.current
    if (!dramaId) return
    setGeneratingScripts(true)
    setGenerationProgress(0)
    try {
      const skeleton = editingSkeleton ? skeletonEdit : parsedContent.skeleton
      const strategy = editingStrategy ? strategyEdit : parsedContent.strategy
      const totalEpisodes = episodeRangeEnd - episodeRangeStart + 1
      let totalGenerated = 0
      let lastError: string | null = null
      for (let epNum = episodeRangeStart; epNum <= episodeRangeEnd; epNum++) {
        setGenerationProgress(Math.round(((epNum - episodeRangeStart) / totalEpisodes) * 100))
        try {
          const result = await api.dramas.generateScripts(dramaId, {
            skeleton: skeleton || '',
            strategy: strategy || '',
            startEpisode: epNum,
            endEpisode: epNum,
            targetDuration,
            genreStyle,
            targetPlatform,
            modelSelection: useAppStore.getState().workspaceModels.llm || undefined,
          })
          if (result.episodes && result.episodes.some((e) => e.scriptStatus === 'completed')) {
            totalGenerated++
          } else if (result.error) {
            lastError = result.error
          }
        } catch (epErr: any) {
          lastError = epErr.message
        }
        if (!mountedRef.current) return
      }
      setGenerationProgress(100)
      await loadScriptStatus()
      if (totalGenerated === 0) {
        toastRef.current({
          title: '剧本生成失败',
          description: lastError || '请检查 AI 供应商配置后重试',
          variant: 'destructive',
        })
      } else if (totalGenerated < totalEpisodes) {
        toastRef.current({
          title: `部分剧本生成成功 (${totalGenerated}/${totalEpisodes})`,
          description: '部分集生成失败，可点击单集「重新生成」按钮重试',
          variant: 'default',
        })
      } else {
        toastRef.current({ title: `剧本生成完成，成功 ${totalGenerated} 集` })
      }
      setActiveTab('scripts')
    } catch (err: any) {
      if (mountedRef.current) {
        toastRef.current({ title: '剧本生成失败', description: err.message, variant: 'destructive' })
      }
    } finally {
      if (mountedRef.current) {
        setGeneratingScripts(false)
        setGenerationProgress(0)
      }
    }
  }
  const handleGenerateAll = async () => {
    const dramaId = selectedDramaIdRef.current
    if (!dramaId) return
    setGeneratingScripts(true)
    setGenerationProgress(0)
    try {
      const skeleton0 = editingSkeleton ? skeletonEdit : (parsedContent.skeleton || '')
      const strategy0 = editingStrategy ? strategyEdit : (parsedContent.strategy || '')
      if (!skeleton0) {
        setGenerationProgress(10)
        toastRef.current({ title: '正在生成故事骨架...' })
        await api.dramas.generateSkeleton(dramaId)
        const novelRes = await api.novels.get(novelIdRef.current!)
        try {
          const pc = JSON.parse(novelRes.parsedContent || '{}')
          setParsedContent(pc)
          if (pc.skeleton) setSkeletonEdit(pc.skeleton)
        } catch { /* ignore */ }
      }
      setGenerationProgress(30)
      const currentSkeleton = editingSkeleton ? skeletonEdit : (parsedContent.skeleton || '')
      if (!strategy0 && currentSkeleton) {
        setGenerationProgress(35)
        toastRef.current({ title: '正在生成改编策略...' })
        await api.dramas.generateStrategy(dramaId, currentSkeleton)
        const novelRes = await api.novels.get(novelIdRef.current!)
        try {
          const pc = JSON.parse(novelRes.parsedContent || '{}')
          setParsedContent(pc)
          if (pc.strategy) setStrategyEdit(pc.strategy)
        } catch { /* ignore */ }
      }
      setGenerationProgress(50)
      const currentStrategy = editingStrategy ? strategyEdit : (parsedContent.strategy || '')
      const totalEpisodes = episodeCount
      let totalGenerated = 0
      let lastError: string | null = null
      for (let epNum = 1; epNum <= totalEpisodes; epNum++) {
        setGenerationProgress(50 + Math.round((epNum / totalEpisodes) * 50))
        try {
          const result = await api.dramas.generateScripts(dramaId, {
            skeleton: currentSkeleton || '',
            strategy: currentStrategy || '',
            startEpisode: epNum,
            endEpisode: epNum,
            targetDuration,
            genreStyle,
            targetPlatform,
          })
          if (result.episodes?.some((e) => e.scriptStatus === 'completed')) {
            totalGenerated++
          } else if (result.error) {
            lastError = result.error
          }
        } catch (epErr: any) {
          lastError = epErr.message
        }
        if (!mountedRef.current) return
      }
      setGenerationProgress(100)
      await loadScriptStatus()
      if (totalGenerated === 0) {
        toastRef.current({
          title: '剧本生成失败',
          description: lastError || '请检查 AI 供应商配置',
          variant: 'destructive',
        })
      } else if (totalGenerated < totalEpisodes) {
        toastRef.current({
          title: `部分成功 (${totalGenerated}/${totalEpisodes})`,
          description: '可点击单集重新生成',
          variant: 'default',
        })
      } else {
        toastRef.current({ title: `剧本生成完成，${totalGenerated} 集` })
      }
      setActiveTab('scripts')
    } catch (err: any) {
      toastRef.current({ title: '生成失败', description: err.message, variant: 'destructive' })
    } finally {
      if (mountedRef.current) {
        setGeneratingScripts(false)
        setGenerationProgress(0)
      }
    }
  }

  return { handleGenerateSkeleton, handleGenerateStrategy, handleGenerateScripts, handleGenerateAll }
}
