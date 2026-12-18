import { describe, expect, it } from 'vitest'
import {
  buildComposeExportView,
  composeExportFilename,
  composeExportSummary,
  formatComposeTime,
} from '@/components/compose-export-panel'
import type { Storyboard } from '@/lib/store'

const storyboard = (overrides: Partial<Storyboard> = {}): Storyboard => ({
  id: 'sb-1', episodeId: 'episode-1', shotNumber: 1, title: '',
  shotType: '', cameraAngle: '', cameraMovement: '', action: '', description: '',
  dialogue: '你好，星幕。', dialogueChar: null, duration: 2.5,
  imagePrompt: null, videoPrompt: null, atmosphere: null, bgmPrompt: null, soundEffect: null,
  firstFrameUrl: null, lastFrameUrl: null, referenceImages: null,
  videoUrl: '/video.mp4', ttsAudioUrl: '/audio.mp3', composedUrl: null,
  status: 'completed', createdAt: '', updatedAt: '',
  ...overrides,
})

describe('合成导出文件名', () => {
  const date = new Date(2026, 11, 16, 23, 59)

  it.each(['srt', 'edl', 'json'] as const)('保留中文标题、本地日期与 %s 扩展名', (format) => {
    expect(composeExportFilename('  星幕剧场 第 2 集  ', format, date)).toBe(`星幕剧场 第 2 集_2026-12-16.${format}`)
  })

  it('移除路径分隔符、非法文件名字符和控制字符', () => {
    expect(composeExportFilename('剧/集\\名称:*?"<>|\n', 'json', date)).toBe('剧_集_名称_________2026-12-16.json')
  })

  it.each([undefined, '', '   ', '...'])('空标题 %s 使用默认名称', (title) => {
    expect(composeExportFilename(title, 'srt', date)).toBe('星幕剧场_2026-12-16.srt')
  })

  it('限制长标题，同时保留完整的日期和扩展名', () => {
    expect(composeExportFilename('星'.repeat(200), 'edl', date)).toBe(`${'星'.repeat(100)}_2026-12-16.edl`)
  })
})

describe('合成时间显示', () => {
  it.each([
    [0, '00:00:00.000'],
    [1.234, '00:00:01.234'],
    [59.9996, '00:01:00.000'],
    [3661.007, '01:01:01.007'],
    [-1, '00:00:00.000'],
    [Number.NaN, '00:00:00.000'],
    [Number.POSITIVE_INFINITY, '00:00:00.000'],
  ])('将 %s 秒显示为 %s', (seconds, text) => {
    expect(formatComposeTime(seconds)).toBe(text)
  })
})

describe('合成计划展示数据', () => {
  it('保留不连续镜头号，与排序后的字幕、时间轴和缺失提示对应，且不修改输入', () => {
    const source = Object.freeze([
      Object.freeze(storyboard({ id: 'sb-9', shotNumber: 9, duration: 0, dialogue: '第九镜', videoUrl: null })),
      Object.freeze(storyboard({ id: 'sb-3', shotNumber: 3, duration: 1.25, dialogue: '第三镜', ttsAudioUrl: null })),
    ])
    const { plan, rows } = buildComposeExportView(source)
    expect(rows.map((row) => [row.shotNumber, row.subtitle, row.start, row.end, row.estimated])).toEqual([
      [3, '第三镜', 0, 1.25, false],
      [9, '第九镜', 1.25, 6.25, true],
    ])
    expect(plan.missing).toEqual({ video: [9], audio: [3] })
    expect(composeExportSummary(plan)).toEqual({
      count: '2 个片段',
      duration: '00:00:06.250（6.25 秒）',
      missingVideo: '缺失视频镜头号：9',
      missingAudio: '缺失音频镜头号：3',
      estimate: '1 个镜头未填写有效时长，按每镜头 5 秒估算；总时长包含估算值。',
    })
    expect(source.map((shot) => shot.shotNumber)).toEqual([9, 3])
  })

  it('相同镜头号保持输入顺序，合成视频可满足视频素材要求', () => {
    const { plan, rows } = buildComposeExportView([
      storyboard({ id: 'first', shotNumber: 7, videoUrl: null, composedUrl: '/composed.mp4' }),
      storyboard({ id: 'second', shotNumber: 7 }),
    ])
    expect(rows.map((row) => row.shotId)).toEqual(['first', 'second'])
    expect(composeExportSummary(plan)).toMatchObject({ missingVideo: '视频素材齐全', missingAudio: '音频素材齐全', estimate: null })
  })

  it('汇总多个缺失镜头与估算时长，避免浮点累加误差进入文案', () => {
    const { plan } = buildComposeExportView([
      storyboard({ shotNumber: 2, duration: -1, videoUrl: null, ttsAudioUrl: null }),
      storyboard({ shotNumber: 5, duration: Number.NaN, videoUrl: null, ttsAudioUrl: null }),
      storyboard({ shotNumber: 6, duration: 0.1 }),
      storyboard({ shotNumber: 8, duration: 0.2 }),
    ])
    expect(composeExportSummary(plan)).toMatchObject({
      duration: '00:00:10.300（10.3 秒）',
      missingVideo: '缺失视频镜头号：2、5',
      missingAudio: '缺失音频镜头号：2、5',
      estimate: '2 个镜头未填写有效时长，按每镜头 5 秒估算；总时长包含估算值。',
    })
  })

  it('空分镜返回空列表和零时长', () => {
    const { plan, rows } = buildComposeExportView([])
    expect(rows).toEqual([])
    expect(composeExportSummary(plan)).toMatchObject({ count: '0 个片段', duration: '00:00:00.000（0 秒）', estimate: null })
  })
})
