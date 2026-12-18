import { useCallback } from 'react'
import type { ChapterInfo, EpisodeStatus } from './types'

export const GENERIC_TITLE_PATTERNS = /^片段\d+$|^第\d+部分$|^第\d+集$|^Episode\s*\d+$/i

export function useChapterTitles(chapters: ChapterInfo[], chapterSearch: string) {
  const cleanChapterTitle = useCallback((ch: ChapterInfo, idx: number): string => {
    if (ch.title && !GENERIC_TITLE_PATTERNS.test(ch.title)) return ch.title
    const firstLine = ch.content.split('\n').find((line) => line.trim().length > 0)?.trim() || ''
    if (firstLine.length >= 2 && !GENERIC_TITLE_PATTERNS.test(firstLine)) {
      return firstLine.length > 40 ? firstLine.slice(0, 40) + '...' : firstLine
    }
    return `第${idx + 1}章`
  }, [])
  const displayChapters = chapters.map((ch, idx) => ({ ...ch, displayTitle: cleanChapterTitle(ch, idx) }))
  const filteredChapters = chapterSearch
    ? displayChapters.filter((chapter) => chapter.displayTitle.includes(chapterSearch))
    : displayChapters
  const getEpisodeDisplayTitle = useCallback((ep: EpisodeStatus): string => {
    if (ep.title && !GENERIC_TITLE_PATTERNS.test(ep.title)) return ep.title
    try {
      const chapterIds: number[] = JSON.parse(ep.sourceChapterIds || '[]')
      const matchedTitles = chapterIds.map((idx) => {
        const chapter = chapters.find((item) => item.index === idx)
        return chapter ? cleanChapterTitle(chapter, chapter.index) : undefined
      }).filter(Boolean) as string[]
      if (matchedTitles.length > 0) return matchedTitles.join(' / ')
    } catch { /* ignore */ }
    return ep.title || `第${ep.episodeNumber}集`
  }, [chapters, cleanChapterTitle])
  return { cleanChapterTitle, displayChapters, filteredChapters, getEpisodeDisplayTitle }
}
