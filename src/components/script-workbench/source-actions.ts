import type { ChangeEvent } from 'react'
import { api, type Novel } from '@/lib/api'
import type { ChapterInfo, ParsedContent } from '@/components/script-workbench/types'
import type { WorkbenchRef, WorkbenchSetter, WorkbenchToast } from '@/components/script-workbench/action-types'

type ChapterEvent = {
  chapter: string
  characters: string
  event: string
  mainline: string
  density: string
  estimatedDuration: string
  emotion: string
}

type SourceActionContext = {
  selectedDramaIdRef: WorkbenchRef<string | null>
  novelIdRef: WorkbenchRef<string | null>
  mountedRef: WorkbenchRef<boolean>
  toastRef: WorkbenchRef<WorkbenchToast>
  setNovel: WorkbenchSetter<Novel | null>
  setChapters: WorkbenchSetter<ChapterInfo[]>
  setParsedContent: WorkbenchSetter<ParsedContent>
  setEventsData: WorkbenchSetter<ChapterEvent[] | null>
  setSkeletonEdit: WorkbenchSetter<string>
  setStrategyEdit: WorkbenchSetter<string>
  setSelectedChapterIdx: WorkbenchSetter<number | null>
  setUploading: WorkbenchSetter<boolean>
  setSubmittingPaste: WorkbenchSetter<boolean>
  setReparsing: WorkbenchSetter<boolean>
  setExtractingEvents: WorkbenchSetter<boolean>
  pastedText: string
  pastedTitle: string
  episodeRangeStart: number
  episodeRangeEnd: number
}

export function createSourceActions({
  selectedDramaIdRef, novelIdRef, mountedRef, toastRef, setNovel, setChapters,
  setParsedContent, setEventsData, setSkeletonEdit, setStrategyEdit,
  setSelectedChapterIdx, setUploading, setSubmittingPaste, setReparsing,
  setExtractingEvents, pastedText, pastedTitle, episodeRangeStart, episodeRangeEnd,
}: SourceActionContext) {
  const handleFileUpload = async (file: File) => {
    const dramaId = selectedDramaIdRef.current
    if (!dramaId) return
    setUploading(true)
    try {
      const result = await api.novels.uploadForDrama(dramaId, file)
      if (!mountedRef.current) return
      setNovel(result.novel)
      setChapters(result.chapters || [])
      toastRef.current({ 
        title: '小说上传成功',
        description: `已识别 ${result.chapters?.length || 0} 个章节，可点击「提取章节事件」生成事件摘要`
      })
    } catch (err: any) {
      if (mountedRef.current) {
        toastRef.current({ title: '上传失败', description: err.message || '请检查文件格式', variant: 'destructive' })
      }
    } finally {
      if (mountedRef.current) setUploading(false)
    }
  }
  const handleFileSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) await handleFileUpload(file)
  }
  const handlePasteSubmit = async () => {
    const dramaId = selectedDramaIdRef.current
    if (!dramaId) return
    if (pastedText.trim().length < 10) {
      toastRef.current({ title: '文本内容过短', description: '请至少粘贴 10 个字符', variant: 'destructive' })
      return
    }
    setSubmittingPaste(true)
    try {
      const result = await api.novels.uploadText(dramaId, pastedText, pastedTitle || undefined)
      if (!mountedRef.current) return
      setNovel(result.novel)
      setChapters(result.chapters || [])
      toastRef.current({
        title: '文本提交成功',
        description: `已识别 ${result.chapters?.length || 0} 个章节，可点击「提取章节事件」生成事件摘要`,
      })
    } catch (err: any) {
      if (mountedRef.current) {
        toastRef.current({
          title: '文本提交失败',
          description: err.message || '请稍后重试',
          variant: 'destructive',
        })
      }
    } finally {
      if (mountedRef.current) setSubmittingPaste(false)
    }
  }
  const handleReparse = async () => {
    const nid = novelIdRef.current
    if (!nid) return
    setReparsing(true)
    try {
      const data = await api.novels.reparse(nid)
      if (!mountedRef.current) return
      setChapters(data.chapters || [])
      setParsedContent({})
      setEventsData(null)
      setSkeletonEdit('')
      setStrategyEdit('')
      setSelectedChapterIdx(null)
      toastRef.current({ title: '重新解析完成', description: `已识别 ${data.chapters?.length || 0} 个章节` })
    } catch (err: any) {
      if (mountedRef.current) {
        toastRef.current({ title: '重新解析失败', description: err.message, variant: 'destructive' })
      }
    } finally {
      if (mountedRef.current) setReparsing(false)
    }
  }
  const handleExtractEvents = async () => {
    const dramaId = selectedDramaIdRef.current
    if (!dramaId) return
    setExtractingEvents(true)
    try {
      const result = await api.ai.extractEvents(dramaId, {
        start: episodeRangeStart,
        end: episodeRangeEnd,
      })
      if (!mountedRef.current) return
      setEventsData(result.events)
      toastRef.current({
        title: '事件提取完成',
        description: `共提取 ${result.events.length} 个章节事件`,
      })
    } catch (err: any) {
      if (mountedRef.current) {
        toastRef.current({
          title: '事件提取失败',
          description: err.message || '请稍后重试',
          variant: 'destructive',
        })
      }
    } finally {
      if (mountedRef.current) setExtractingEvents(false)
    }
  }

  return { handleFileUpload, handleFileSelect, handlePasteSubmit, handleReparse, handleExtractEvents }
}
