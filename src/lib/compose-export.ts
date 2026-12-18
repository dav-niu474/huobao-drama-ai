import type { Storyboard } from '@/lib/store'

const DEFAULT_DURATION = 5
const MICROSECONDS = 1_000_000
const EDL_FPS = 24

export interface ComposeClip {
  shotId: string
  order: number
  videoUrl: string | null
  audioUrl: string | null
  subtitle: string
  duration: number
  start: number
  end: number
  estimated: boolean
}

export interface ComposePlan {
  clips: ComposeClip[]
  totalDuration: number
  missing: {
    video: number[]
    audio: number[]
  }
}

type StoryboardInput = Partial<Storyboard> & Record<string, unknown>

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const asStoryboard = (value: unknown): StoryboardInput =>
  isRecord(value) ? value as StoryboardInput : {}

const finiteNumber = (value: unknown): number | null => {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

const textValue = (value: unknown): string =>
  typeof value === 'string' ? value : ''

const urlValue = (value: unknown): string | null => {
  const valueText = textValue(value).trim()
  return valueText ? valueText : null
}

/** Build a deterministic, serializable composition plan from storyboard data. */
export function buildComposePlan(storyboards: readonly Storyboard[] | unknown): ComposePlan {
  const source = Array.isArray(storyboards) ? storyboards : []
  const entries = source.map((value, index) => {
    const storyboard = asStoryboard(value)
    const shotNumber = finiteNumber(storyboard.shotNumber)
    return { storyboard, index, shotNumber: shotNumber ?? index + 1 }
  }).sort((a, b) => a.shotNumber - b.shotNumber || a.index - b.index)

  let cursor = 0
  const missingVideo: number[] = []
  const missingAudio: number[] = []
  const clips = entries.map(({ storyboard, shotNumber }, index) => {
    const durationValue = finiteNumber(storyboard.duration)
    const duration = durationValue !== null && durationValue > 0 ? durationValue : DEFAULT_DURATION
    const estimated = durationValue === null || durationValue <= 0
    const videoUrl = urlValue(storyboard.composedUrl) ?? urlValue(storyboard.videoUrl)
    const audioUrl = urlValue(storyboard.ttsAudioUrl)
    if (!videoUrl) missingVideo.push(shotNumber)
    if (!audioUrl) missingAudio.push(shotNumber)

    const clip: ComposeClip = {
      shotId: textValue(storyboard.id) || `shot-${shotNumber}`,
      order: index + 1,
      videoUrl,
      audioUrl,
      subtitle: textValue(storyboard.dialogue),
      duration,
      start: cursor,
      end: cursor + duration,
      estimated,
    }
    cursor += duration
    return clip
  })

  return { clips, totalDuration: cursor, missing: { video: missingVideo, audio: missingAudio } }
}

const toMilliseconds = (seconds: unknown): number => {
  const value = finiteNumber(seconds) ?? 0
  return Math.max(0, Math.round(value * 1000))
}

const srtTimestamp = (seconds: unknown): string => {
  const milliseconds = toMilliseconds(seconds)
  const hours = Math.floor(milliseconds / 3_600_000)
  const minutes = Math.floor((milliseconds % 3_600_000) / 60_000)
  const secs = Math.floor((milliseconds % 60_000) / 1000)
  const millis = milliseconds % 1000
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(millis).padStart(3, '0')}`
}

/** Export non-empty clip subtitles as an SRT subtitle file. */
export function exportSrt(plan: ComposePlan | unknown): string {
  const clips = isRecord(plan) && Array.isArray(plan.clips) ? plan.clips : []
  const entries = clips.filter((clip): clip is ComposeClip =>
    isRecord(clip) && typeof clip.subtitle === 'string' && clip.subtitle.trim().length > 0
  )
  return entries.map((clip, index) => {
    const subtitle = clip.subtitle.replace(/\r?\n/g, '\n')
    return `${index + 1}\n${srtTimestamp(clip.start)} --> ${srtTimestamp(clip.end)}\n${subtitle}\n`
  }).join('\n')
}

const edlTimecode = (seconds: unknown): string => {
  const value = Math.max(0, finiteNumber(seconds) ?? 0)
  const totalFrames = Math.round(value * EDL_FPS)
  const frames = totalFrames % EDL_FPS
  const totalSeconds = Math.floor(totalFrames / EDL_FPS)
  const secs = totalSeconds % 60
  const totalMinutes = Math.floor(totalSeconds / 60)
  const minutes = totalMinutes % 60
  const hours = Math.floor(totalMinutes / 60)
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}:${String(frames).padStart(2, '0')}`
}

/** Export a compact CMX3600 EDL using a 24 fps non-drop-frame timecode. */
export function exportEdl(plan: ComposePlan | unknown, title = 'StarStage 2.0'): string {
  const clips = isRecord(plan) && Array.isArray(plan.clips) ? plan.clips : []
  const lines = [`TITLE: ${textValue(title) || 'StarStage 2.0'}`, 'FCM: NON-DROP FRAME']
  clips.forEach((clip, index) => {
    if (!isRecord(clip)) return
    const duration = finiteNumber(clip.duration) ?? 0
    lines.push(
      `${String(index + 1).padStart(3, '0')}  AX       V     C        ${edlTimecode(0)} ${edlTimecode(duration)} ${edlTimecode(clip.start)} ${edlTimecode(clip.end)}`,
      `* FROM CLIP NAME: ${textValue(clip.shotId) || `shot-${index + 1}`}`,
    )
  })
  return `${lines.join('\n')}\n`
}

export interface JianyingMaterial {
  id: string
  url: string
  duration: number
}

export interface JianyingSegment {
  material_id: string
  source_timerange: { start: number; duration: number }
  target_timerange: { start: number; duration: number }
}

/** Build a small Jianying-compatible draft skeleton with microsecond ranges. */
export function exportJianyingDraft(plan: ComposePlan | unknown, title = 'StarStage 2.0'): object {
  const clips = isRecord(plan) && Array.isArray(plan.clips) ? plan.clips : []
  const videos: JianyingMaterial[] = []
  const audios: JianyingMaterial[] = []
  const texts: Array<{ id: string; text: string }> = []
  const videoSegments: JianyingSegment[] = []
  const audioSegments: JianyingSegment[] = []
  const textSegments: Array<JianyingSegment & { text: string }> = []

  clips.forEach((clip, index) => {
    if (!isRecord(clip)) return
    const shotId = textValue(clip.shotId) || `shot-${index + 1}`
    const start = Math.max(0, Math.round((finiteNumber(clip.start) ?? 0) * MICROSECONDS))
    const duration = Math.max(0, Math.round((finiteNumber(clip.duration) ?? 0) * MICROSECONDS))
    if (urlValue(clip.videoUrl)) {
      const id = `video-${shotId}`
      videos.push({ id, url: urlValue(clip.videoUrl) as string, duration })
      videoSegments.push({ material_id: id, source_timerange: { start: 0, duration }, target_timerange: { start, duration } })
    }
    if (urlValue(clip.audioUrl)) {
      const id = `audio-${shotId}`
      audios.push({ id, url: urlValue(clip.audioUrl) as string, duration })
      audioSegments.push({ material_id: id, source_timerange: { start: 0, duration }, target_timerange: { start, duration } })
    }
    const subtitle = textValue(clip.subtitle)
    if (subtitle.trim()) {
      const id = `text-${shotId}`
      texts.push({ id, text: subtitle })
      textSegments.push({ material_id: id, source_timerange: { start: 0, duration }, target_timerange: { start, duration }, text: subtitle })
    }
  })

  const totalDuration = Math.max(0, Math.round(((finiteNumber(isRecord(plan) ? plan.totalDuration : null) ?? 0)) * MICROSECONDS))
  return {
    draft_version: '5.0',
    title: textValue(title) || 'StarStage 2.0',
    duration: totalDuration,
    tracks: {
      video: videoSegments,
      audio: audioSegments,
      text: textSegments,
    },
    materials: { videos, audios, texts },
  }
}
