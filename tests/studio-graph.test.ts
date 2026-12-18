import { describe, expect, it } from 'vitest'
import { buildStudioGraph, layoutNodes, shotStatusSummary, type StudioGraphInput } from '../src/lib/studio-graph'

const fixture: StudioGraphInput = {
  episode: { id: 'episode-1', title: '雨夜重逢', scriptStatus: 'completed', scriptContent: '林夏来到车站。' },
  characters: [
    { id: 'lin', name: '林夏', imageUrl: '/lin.png', imagePrompt: '蓝色大衣', appearance: '短发', personality: '沉静' },
    { id: 'chen', name: '陈舟', imageUrl: '/chen.png' },
    { id: 'other', name: '许宁' },
  ],
  scenes: [{ id: 'station', location: '车站', prompt: '雨夜的车站', imageUrl: '/station.png', timeOfDay: '夜晚' }],
  storyboards: [
    { id: 's2', shotNumber: 2, title: '对望', status: 'processing', duration: 6, dialogueChar: '陈舟', dialogue: '许宁还好吗？', ttsAudioUrl: '/voice.mp3', referenceImages: '["/station.png"]' },
    { id: 's1', shotNumber: 1, title: '抵达', status: 'completed', duration: 3, description: '林夏走进车站', action: '林夏抬头', imagePrompt: '雨中近景', videoPrompt: '镜头缓慢推近', firstFrameUrl: '/shot.png' },
  ],
}

function graph(overrides: Partial<StudioGraphInput> = {}) {
  return buildStudioGraph({ ...fixture, ...overrides })
}

describe('buildStudioGraph', () => {
  it('生成四种节点，保留现有字段的展示信息', () => {
    const { nodes } = graph()
    expect(nodes).toHaveLength(7)
    expect(nodes.map((node) => node.type)).toEqual(['script', 'character', 'character', 'character', 'scene', 'shot', 'shot'])
    expect(nodes.find((node) => node.id === 'script:episode-1')).toMatchObject({ label: '雨夜重逢', status: 'completed', metadata: { scriptContent: '林夏来到车站。' } })
    expect(nodes.find((node) => node.id === 'character:lin')).toMatchObject({ label: '林夏', thumbnailUrl: '/lin.png', status: 'ready', metadata: { imagePrompt: '蓝色大衣' } })
    expect(nodes.find((node) => node.id === 'character:other')?.status).toBe('pending')
    expect(nodes.find((node) => node.id === 'scene:station')).toMatchObject({ label: '车站', metadata: { prompt: '雨夜的车站' } })
    expect(nodes.find((node) => node.id === 'shot:s1')).toMatchObject({ sourceId: 's1', thumbnailUrl: '/shot.png', metadata: { duration: 3, imagePrompt: '雨中近景', videoPrompt: '镜头缓慢推近' } })
  })

  it('按 shotNumber 排列分镜以及剧本到分镜的顺序边', () => {
    const { nodes, edges } = graph()
    expect(nodes.filter((node) => node.type === 'shot').map((node) => node.id)).toEqual(['shot:s1', 'shot:s2'])
    expect(edges.filter((edge) => edge.type === 'sequence')).toEqual([
      { id: 'script:episode-1->shot:s1', source: 'script:episode-1', target: 'shot:s1', type: 'sequence', order: 1 },
      { id: 'script:episode-1->shot:s2', source: 'script:episode-1', target: 'shot:s2', type: 'sequence', order: 2 },
    ])
  })

  it('从出场文字、说话角色和参考图生成有方向的关联，排除仅被台词提及的人', () => {
    const { nodes, edges } = graph()
    expect(edges.filter((edge) => edge.type !== 'sequence').map(({ source, target, evidence }) => ({ source, target, evidence }))).toEqual([
      { source: 'shot:s1', target: 'character:lin', evidence: 'text' },
      { source: 'shot:s1', target: 'scene:station', evidence: 'text' },
      { source: 'shot:s2', target: 'character:chen', evidence: 'text' },
      { source: 'shot:s2', target: 'scene:station', evidence: 'reference-image' },
    ])
    expect(edges.some((edge) => edge.target === 'character:other')).toBe(false)
    expect(new Set(edges.map((edge) => edge.id)).size).toBe(edges.length)
    const ids = new Set(nodes.map((node) => node.id))
    expect(edges.every((edge) => ids.has(edge.source) && ids.has(edge.target))).toBe(true)
  })

  it('锁定图优先用于资产缩略图，同时能够关联角色参考图', () => {
    const { nodes, edges } = graph({
      characters: [{ id: 'lin', name: '林夏', styleLock: true, lockedReferenceImage: '/locked.png', imageUrl: '/lin.png' }],
      scenes: [],
      storyboards: [{ id: 's', referenceImages: '["/locked.png","/locked.png","",null,42]', lastFrameUrl: '/last.png' }],
    })
    expect(nodes.find((node) => node.type === 'character')?.thumbnailUrl).toBe('/locked.png')
    expect(nodes.find((node) => node.type === 'shot')).toMatchObject({ thumbnailUrl: '/last.png', metadata: { referenceImages: ['/locked.png'] } })
    expect(edges.filter((edge) => edge.type === 'character')).toHaveLength(1)
  })

  it('参考图可以作为分镜缩略图，损坏或非数组 JSON 被安全忽略', () => {
    const { nodes } = graph({ storyboards: [
      { id: 'a', referenceImages: '["/reference.png"]' },
      { id: 'b', referenceImages: '{bad' },
      { id: 'c', referenceImages: '{"url":"/not-an-array.png"}' },
      { id: 'd', referenceImages: 'null' },
    ] })
    const shots = nodes.filter((node) => node.type === 'shot')
    expect(shots.map((node) => node.thumbnailUrl)).toEqual(['/reference.png', null, null, null])
    expect(shots.map((node) => node.metadata.referenceImages)).toEqual([['/reference.png'], [], [], []])
  })

  it('重复或缺失编号稳定排序，缺少编号的分镜排在最后', () => {
    const { nodes } = graph({ storyboards: [
      { id: 'missing' }, { id: 'b', shotNumber: 2 }, { id: 'a', shotNumber: 1 },
      { id: 'b2', shotNumber: 2 }, { id: 'invalid', shotNumber: NaN },
    ] })
    expect(nodes.filter((node) => node.type === 'shot').map((node) => node.sourceId)).toEqual(['a', 'b', 'b2', 'missing', 'invalid'])
  })

  it('跨类型同名 ID、缺少 ID 和重复 ID 不会造成节点或边冲突', () => {
    const { nodes, edges } = graph({
      episode: { id: 'same' }, characters: [{ id: 'same', name: '甲' }, { name: '乙' }, { id: 'same', name: '丙' }],
      scenes: [{ id: 'same', location: '车站' }], storyboards: [{ id: 'same', description: '甲、乙、丙在车站' }, {}, { id: 'same' }],
    })
    expect(new Set(nodes.map((node) => node.id)).size).toBe(nodes.length)
    expect(new Set(edges.map((edge) => edge.id)).size).toBe(edges.length)
    expect(nodes.every((node) => !!node.label)).toBe(true)
  })

  it('英文角色匹配忽略大小写，并避免名字子串的错误关联', () => {
    const { edges } = graph({ characters: [{ id: 'ann', name: 'Ann' }, { id: 'anna', name: 'Anna' }], scenes: [], storyboards: [{ id: 's', dialogueChar: 'ANNA' }] })
    expect(edges.filter((edge) => edge.type === 'character').map((edge) => edge.target)).toEqual(['character:anna'])
  })

  it('只有配音 URL 才标记配音，只有台词才标记字幕，无效时长保持未知', () => {
    const { nodes } = graph({ storyboards: [
      { id: 'a', duration: 2.5, dialogue: '你好' }, { id: 'b', duration: 0, ttsAudioUrl: '/audio.mp3' },
      { id: 'c', duration: -1, dialogue: '  ', ttsAudioUrl: ' ' }, { id: 'd', duration: Infinity },
    ] })
    expect(nodes.filter((node) => node.type === 'shot').map(({ metadata: m }) => [m.duration, m.hasAudio, m.hasSubtitle])).toEqual([
      [2.5, false, true], [null, true, false], [null, false, false], [null, false, false],
    ])
  })

  it('冻结的输入可以重复构建，且原始记录和顺序不变', () => {
    const input: StudioGraphInput = {
      episode: Object.freeze({ ...fixture.episode }),
      characters: Object.freeze(fixture.characters!.map((item) => Object.freeze({ ...item }))),
      scenes: Object.freeze(fixture.scenes!.map((item) => Object.freeze({ ...item }))),
      storyboards: Object.freeze(fixture.storyboards!.map((item) => Object.freeze({ ...item }))),
    }
    Object.freeze(input)
    const before = JSON.stringify(input)
    expect(buildStudioGraph(input)).toEqual(buildStudioGraph(input))
    expect(JSON.stringify(input)).toBe(before)
    expect(input.storyboards![0]?.id).toBe('s2')
  })

  it('空数据、缺失集合和空记录都不崩溃，也不产生悬空引用', () => {
    expect(graph({ episode: null, characters: [], scenes: [], storyboards: [] })).toEqual({ nodes: [], edges: [] })
    expect(buildStudioGraph({} as StudioGraphInput)).toEqual({ nodes: [], edges: [] })
    const { nodes, edges } = graph({ episode: undefined, characters: [null, {}], scenes: undefined, storyboards: [undefined, {}] })
    expect(nodes).toHaveLength(2)
    expect(edges).toEqual([])
    expect(nodes.every((node) => node.status === 'pending' && node.thumbnailUrl === null)).toBe(true)
    expect(nodes.find((node) => node.type === 'shot')?.metadata.duration).toBeNull()
  })
})

describe('layoutNodes', () => {
  it('脚本、资产、分镜分列；同列 y 严格递增且所有卡片矩形互不重叠', () => {
    const nodes = graph().nodes
    const before = JSON.stringify(nodes)
    const positioned = layoutNodes(Object.freeze(nodes))
    expect(new Set(positioned.map((node) => node.x)).size).toBe(3)
    const script = positioned.find((node) => node.type === 'script')!
    const character = positioned.find((node) => node.type === 'character')!
    const scene = positioned.find((node) => node.type === 'scene')!
    const shot = positioned.find((node) => node.type === 'shot')!
    expect(script.x + script.width).toBeLessThan(character.x)
    expect(character.x).toBe(scene.x)
    expect(scene.x + scene.width).toBeLessThan(shot.x)
    for (const column of ['script', 'asset', 'shot']) {
      const group = positioned.filter((node) => node.column === column)
      for (let i = 1; i < group.length; i++) expect(group[i].y).toBeGreaterThan(group[i - 1].y + group[i - 1].height)
    }
    for (let i = 0; i < positioned.length; i++) {
      const a = positioned[i]
      expect([a.x, a.y, a.width, a.height].every(Number.isFinite)).toBe(true)
      for (const b of positioned.slice(i + 1)) {
        expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true)
      }
    }
    expect(JSON.stringify(nodes)).toBe(before)
    expect(layoutNodes(nodes)).toEqual(positioned)
  })

  it('空布局为空数组', () => {
    expect(layoutNodes([])).toEqual([])
  })
})

describe('shotStatusSummary', () => {
  it('统计所有原始状态，缺省状态按 pending，未知状态也保留', () => {
    expect(shotStatusSummary([
      { status: 'completed' }, { status: 'completed' }, { status: 'processing' }, { status: 'failed' },
      { status: 'pending' }, {}, { status: '  ' }, { status: ' queued ' },
    ])).toEqual({ completed: 2, processing: 1, failed: 1, pending: 3, queued: 1 })
  })

  it('状态名与对象原型属性相同仍可正确计数', () => {
    const result = shotStatusSummary([{ status: '__proto__' }, { status: '__proto__' }, { status: 'constructor' }])
    expect(result['__proto__']).toBe(2)
    expect(result['constructor']).toBe(1)
    expect(Object.values(result).reduce((sum, count) => sum + count, 0)).toBe(3)
  })

  it('忽略空记录，空或缺失集合返回空统计', () => {
    expect(shotStatusSummary([])).toEqual({})
    expect(shotStatusSummary(null)).toEqual({})
    expect(shotStatusSummary(undefined)).toEqual({})
    expect(shotStatusSummary([null, undefined, {}])).toEqual({ pending: 1 })
  })
})
