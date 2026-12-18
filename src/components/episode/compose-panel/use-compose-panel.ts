import { useState } from 'react'
import type { Storyboard } from '@/lib/store'
import { mergeVideosInBrowser } from '@/lib/browser-compose'
import type { ComposeStats, BrowserMergeState } from './types'

export function useComposePanel(storyboards: Storyboard[]): ComposeStats & BrowserMergeState {
  const [browserMerging, setBrowserMerging] = useState(false)
  const [browserProgress, setBrowserProgress] = useState('')
  const [browserMessage, setBrowserMessage] = useState('')
  const totalShots = storyboards.length
  const shotsWithImage = storyboards.filter((s) => s.firstFrameUrl).length
  const shotsWithVideo = storyboards.filter((s) => s.videoUrl).length
  const shotsWithTts = storyboards.filter((s) => s.ttsAudioUrl).length
  const shotsComposed = storyboards.filter((s) => s.composedUrl).length
  const shotsWithDialogue = storyboards.filter((s) => s.dialogue).length
  const videoShots = storyboards.filter((s) => s.videoUrl || s.composedUrl)
  const browserVideoShots = storyboards.filter((s) => s.composedUrl || s.videoUrl)
  const pipelinePercent = totalShots > 0
    ? Math.round(((shotsWithImage + shotsWithVideo + shotsWithTts + shotsComposed) / (totalShots * 4)) * 100)
    : 0

  const handleBrowserMerge = async () => {
    setBrowserMerging(true)
    setBrowserMessage('')
    try {
      const blob = await mergeVideosInBrowser(
        browserVideoShots.map((shot) => shot.composedUrl || shot.videoUrl!),
        (_ratio, stage) => setBrowserProgress(stage),
      )
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'starstage-episode.mp4'
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setBrowserMessage('浏览器合成成功，已开始下载')
    } catch (error) {
      setBrowserMessage(error instanceof Error ? error.message : '浏览器合成失败，请重试')
    } finally {
      setBrowserMerging(false)
      setBrowserProgress('')
    }
  }

  return {
    totalShots, shotsWithImage, shotsWithVideo, shotsWithTts, shotsComposed, shotsWithDialogue,
    videoShots, browserVideoShots, pipelinePercent, browserMerging, browserProgress, browserMessage,
    handleBrowserMerge,
  }
}
