import { describe, expect, it } from 'vitest'
import {
  buildComposePlan,
  exportEdl,
  exportJianyingDraft,
  exportSrt,
} from '@/lib/compose-export'

const storyboard = (overrides: Record<string, unknown> = {}) => ({
  id: 'sb-1',
  shotNumber: 1,
  duration: 2.5,
  dialogue: '你好，星幕。',
  videoUrl: 'https://cdn.example/one.mp4',
  ttsAudioUrl: 'https://cdn.example/one.mp3',
  composedUrl: null,
  ...overrides,
})

describe('compose export', () => {
  it('按 shotNumber 排序并累计时间，缺失时长使用 5 秒', () => {
    const plan = buildComposePlan([
      storyboard({ id: 'sb-3', shotNumber: 3, duration: undefined, dialogue: '第三镜' }),
      storyboard({ id: 'sb-1', shotNumber: 1, duration: 2, dialogue: '第一镜' }),
      storyboard({ id: 'sb-2', shotNumber: 2, duration: 3, dialogue: '第二镜' }),
    ])

    expect(plan.clips.map((clip) => [clip.shotId, clip.order, clip.start, clip.end])).toEqual([
      ['sb-1', 1, 0, 2],
      ['sb-2', 2, 2, 5],
      ['sb-3', 3, 5, 10],
    ])
    expect(plan.clips[2].estimated).toBe(true)
    expect(plan.totalDuration).toBe(10)
  })

  it('统计缺失的视频和音频资源', () => {
    const plan = buildComposePlan([
      storyboard({ shotNumber: 2, videoUrl: '', ttsAudioUrl: null }),
      storyboard({ shotNumber: 1, videoUrl: null, ttsAudioUrl: null }),
    ])
    expect(plan.missing).toEqual({ video: [1, 2], audio: [1, 2] })
  })

  it('输出 SRT 字幕时间轴', () => {
    const plan = buildComposePlan([
      storyboard({ duration: 1.234, dialogue: '第一句' }),
      storyboard({ id: 'sb-2', shotNumber: 2, duration: 2, dialogue: '' }),
      storyboard({ id: 'sb-3', shotNumber: 3, duration: 1, dialogue: '第三句' }),
    ])
    expect(exportSrt(plan)).toBe(
      '1\n00:00:00,000 --> 00:00:01,234\n第一句\n\n' +
      '2\n00:00:03,234 --> 00:00:04,234\n第三句\n',
    )
  })

  it('输出包含标题和片段的 CMX3600 EDL', () => {
    const plan = buildComposePlan([storyboard({ id: 'shot-a', duration: 2 })])
    const edl = exportEdl(plan, '第 1 集成片')
    expect(edl).toContain('TITLE: 第 1 集成片')
    expect(edl).toContain('001  AX       V     C')
    expect(edl).toContain('* FROM CLIP NAME: shot-a')
  })

  it('生成剪映草稿轨道并将时间换算为微秒', () => {
    const plan = buildComposePlan([
      storyboard({ id: 'shot-a', duration: 1.5, dialogue: '字幕 A' }),
      storyboard({ id: 'shot-b', shotNumber: 2, duration: 2, dialogue: '字幕 B', ttsAudioUrl: null }),
    ])
    const draft = exportJianyingDraft(plan, '第 1 集') as {
      title: string
      duration: number
      tracks: { video: Array<{ target_timerange: { start: number; duration: number } }>; audio: unknown[]; text: unknown[] }
      materials: { videos: Array<{ url: string }>; audios: Array<{ url: string }> }
    }
    expect(draft.title).toBe('第 1 集')
    expect(draft.duration).toBe(3_500_000)
    expect(draft.tracks.video[0].target_timerange).toEqual({ start: 0, duration: 1_500_000 })
    expect(draft.tracks.video[1].target_timerange.start).toBe(1_500_000)
    expect(draft.tracks.audio).toHaveLength(1)
    expect(draft.tracks.text).toHaveLength(2)
    expect(draft.materials.videos[0].url).toBe('https://cdn.example/one.mp4')
  })

  it('安全处理空输入', () => {
    const plan = buildComposePlan([])
    expect(plan).toEqual({ clips: [], totalDuration: 0, missing: { video: [], audio: [] } })
    expect(exportSrt(plan)).toBe('')
    expect(exportEdl(plan, '空批次')).toContain('TITLE: 空批次')
    const draft = exportJianyingDraft(plan, '空批次') as { duration: number; tracks: Record<string, unknown[]> }
    expect(draft.duration).toBe(0)
    expect(draft.tracks).toEqual({ video: [], audio: [], text: [] })
  })
})
