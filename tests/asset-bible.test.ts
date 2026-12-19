import { describe, expect, it } from 'vitest'
import {
  assessCharacterBible,
  assessSceneBible,
  bibleSummary,
  characterDistinctiveness,
  compileCharacterSheetPrompt,
  compileScenePrompt,
  emptyCharacterBible,
  emptySceneBible,
  isAssetStale,
  isCharacterBibleEmpty,
  isSceneBibleEmpty,
  parseAssetRefs,
  parseCharacterBible,
  parseColorScript,
  parseSceneBible,
  type CharacterBible,
  type SceneBible,
} from '@/lib/asset-bible'

const fullCharacter: CharacterBible = {
  identity: '28岁女刑警，冷静克制',
  face: '鹅蛋脸，丹凤眼，左眉尾小痣',
  hair: '黑色高马尾，鬓角碎发',
  body: '168cm，挺拔利落',
  wardrobe: '深灰风衣配白衬衫，黑色长裤',
  materials: '哑光棉质风衣，皮质腰带',
  palette: '深灰与藏青为主，红色围巾点缀',
  performance: '眼神锐利，动作干脆',
  anchorWords: ['高马尾', '红围巾', '眉尾痣'],
  taboos: '不要甜美妆容，不要长裙',
  voice: '清冷女声，语速偏快',
}

const fullScene: SceneBible = {
  space: '老城区派出所大厅，纵深走廊',
  setDressing: '木质长椅，公告栏，绿植',
  materials: '水磨石地面，斑驳墙面',
  timeLight: '清晨，侧窗斜射阳光',
  colorTemp: '偏冷，约5600K',
  mood: '肃穆中带烟火气',
  lens: '24mm广角建立镜头',
  taboos: '不要现代电子屏',
}

describe('parseCharacterBible', () => {
  it('null / 空字符串 / 坏 JSON 都归一化为空圣经', () => {
    expect(parseCharacterBible(null)).toEqual(emptyCharacterBible())
    expect(parseCharacterBible('')).toEqual(emptyCharacterBible())
    expect(parseCharacterBible('{}')).toEqual(emptyCharacterBible())
    expect(parseCharacterBible('not json')).toEqual(emptyCharacterBible())
    expect(parseCharacterBible(undefined)).toEqual(emptyCharacterBible())
  })

  it('解析 JSON 字符串并 trim，anchorWords 字符串拆分去重', () => {
    const b = parseCharacterBible(JSON.stringify({
      face: '  鹅蛋脸  ',
      anchorWords: '高马尾，红围巾、 高马尾 , 眉尾痣',
    }))
    expect(b.face).toBe('鹅蛋脸')
    expect(b.anchorWords).toEqual(['高马尾', '红围巾', '眉尾痣'])
  })

  it('anchorWords 数组去重（大小写不敏感）并过滤空值', () => {
    const b = parseCharacterBible({ anchorWords: ['Scar', 'scar', '', ' 红围巾 '] })
    expect(b.anchorWords).toEqual(['Scar', '红围巾'])
  })

  it('LLM 别名字段兜底，主字段优先', () => {
    const b = parseCharacterBible({
      clothing: '深灰风衣', hairstyle: '高马尾', build: '挺拔',
      wardrobe: '藏青西装', anchor_words: ['红围巾'],
    })
    expect(b.wardrobe).toBe('藏青西装')
    expect(b.hair).toBe('高马尾')
    expect(b.body).toBe('挺拔')
    expect(b.anchorWords).toEqual(['红围巾'])
  })

  it('legacy：空圣经时 appearance 进 face，但完整度仍不达标', () => {
    const b = parseCharacterBible('{}', {
      appearance: '长发美女，穿白裙子', personality: '温柔', age: 24, gender: '女', voiceStyle: '甜美女声',
    })
    expect(b.face).toBe('长发美女，穿白裙子')
    expect(b.identity).toBe('女，24岁，温柔')
    expect(b.voice).toBe('甜美女声')
    const assessment = assessCharacterBible(b)
    expect(assessment.ready).toBe(false)
    expect(assessment.score).toBeLessThan(70)
    expect(assessment.missing).toContain('wardrobe')
    expect(assessment.missing).toContain('anchorWords')
  })

  it('legacy：圣经已有内容时不拿 appearance 补 face/wardrobe', () => {
    const b = parseCharacterBible({ wardrobe: '深灰风衣' }, { appearance: '长发美女穿白裙子' })
    expect(b.face).toBe('')
    expect(b.wardrobe).toBe('深灰风衣')
  })

  it('legacy：identity/voice 已有值不被覆盖', () => {
    const b = parseCharacterBible(
      { identity: '女刑警', voice: '清冷女声' },
      { gender: '女', age: '28岁', personality: '冷静', voiceStyle: '甜美女声' },
    )
    expect(b.identity).toBe('女刑警')
    expect(b.voice).toBe('清冷女声')
  })
})

describe('parseSceneBible / parseColorScript', () => {
  it('legacy：空圣经时 location+description 进 space，timeOfDay 进 timeLight', () => {
    const b = parseSceneBible(null, { location: '派出所大厅', description: '纵深走廊', timeOfDay: '清晨' })
    expect(b.space).toBe('派出所大厅，纵深走廊')
    expect(b.timeLight).toBe('清晨')
    expect(assessSceneBible(b).ready).toBe(false)
  })

  it('legacy：只有 prompt 时进 space；圣经已有内容不覆盖', () => {
    expect(parseSceneBible('{}', { prompt: '雨夜小巷' }).space).toBe('雨夜小巷')
    const b = parseSceneBible({ space: '派出所大厅' }, { location: '别处', description: '别的内容' })
    expect(b.space).toBe('派出所大厅')
  })

  it('colorScript 解析与别名', () => {
    expect(parseColorScript('{"primary":"藏青","accentColor":"正红"}')).toEqual({
      primary: '藏青', secondary: '', accent: '正红', notes: '',
    })
    expect(parseColorScript(null)).toEqual({ primary: '', secondary: '', accent: '', notes: '' })
  })

  it('isCharacterBibleEmpty / isSceneBibleEmpty', () => {
    expect(isCharacterBibleEmpty('{}')).toBe(true)
    expect(isCharacterBibleEmpty(null)).toBe(true)
    expect(isCharacterBibleEmpty({ anchorWords: ['红围巾'] })).toBe(false)
    expect(isCharacterBibleEmpty(fullCharacter)).toBe(false)
    expect(isSceneBibleEmpty('{}')).toBe(true)
    expect(isSceneBibleEmpty({ mood: '肃穆' })).toBe(false)
    expect(emptySceneBible().space).toBe('')
  })
})

describe('assessCharacterBible', () => {
  it('完整圣经 100 分 ready', () => {
    expect(assessCharacterBible(fullCharacter)).toEqual({ score: 100, missing: [], ready: true })
  })

  it('空圣经 0 分，全部字段 missing', () => {
    const a = assessCharacterBible(emptyCharacterBible())
    expect(a.score).toBe(0)
    expect(a.ready).toBe(false)
    expect(a.missing).toHaveLength(11)
  })

  it('锚点词不在 3-5 时不 ready（2 个 / 6 个）', () => {
    expect(assessCharacterBible({ ...fullCharacter, anchorWords: ['高马尾', '红围巾'] }).ready).toBe(false)
    const six = assessCharacterBible({
      ...fullCharacter,
      anchorWords: ['高马尾', '红围巾', '眉尾痣', '风衣', '皮带', '丹凤眼'],
    })
    expect(six.ready).toBe(false)
    expect(six.missing).toContain('anchorWords')
  })

  it('核心字段 face/hair/wardrobe 任一为空不 ready', () => {
    for (const field of ['face', 'hair', 'wardrobe'] as const) {
      expect(assessCharacterBible({ ...fullCharacter, [field]: '' }).ready).toBe(false)
    }
  })

  it('过短字段半分且计入 missing', () => {
    const a = assessCharacterBible({ ...fullCharacter, hair: '黑发' })
    expect(a.score).toBe(94) // hair 权重 12，半分少 6
    expect(a.missing).toContain('hair')
  })
})

describe('assessSceneBible', () => {
  it('完整场景圣经 100 分 ready', () => {
    expect(assessSceneBible(fullScene)).toEqual({ score: 100, missing: [], ready: true })
  })

  it('核心字段 space/setDressing/timeLight 缺失不 ready', () => {
    for (const field of ['space', 'setDressing', 'timeLight'] as const) {
      expect(assessSceneBible({ ...fullScene, [field]: '' }).ready).toBe(false)
    }
    expect(assessSceneBible(emptySceneBible()).score).toBe(0)
  })
})

describe('compileCharacterSheetPrompt', () => {
  it('完整圣经：层序固定、coverage 100、ready、prompt 含锚点与构图', () => {
    const compiled = compileCharacterSheetPrompt({
      name: '林晚',
      bible: fullCharacter,
      colorScript: { primary: '藏青', secondary: '深灰', accent: '正红', notes: '冷调为主' },
      projectStyle: '都市悬疑写实风',
    })
    expect(compiled.layers.map((l) => l.key)).toEqual([
      'identity', 'appearance', 'wardrobe', 'composition', 'lighting', 'style', 'quality', 'negative',
    ])
    expect(compiled.coverage).toBe(100)
    expect(compiled.missingLayers).toEqual([])
    expect(compiled.ready).toBe(true)
    expect(compiled.fix).toBeUndefined()
    expect(compiled.prompt).toContain('林晚')
    expect(compiled.prompt).toContain('锚点词：高马尾、红围巾、眉尾痣')
    expect(compiled.prompt).toContain('深灰风衣')
    expect(compiled.prompt).toContain('single character design sheet')
    expect(compiled.prompt).toContain('全剧色彩脚本：主色 藏青')
    expect(compiled.negativePrompt).toContain('禁忌：不要甜美妆容')
    expect(compiled.negativePrompt).toContain('inconsistent identity')
    expect(compiled.prompt).not.toContain('inconsistent identity')
  })

  it('editablePrompt 追加为 user 层，不替换圣经层', () => {
    const compiled = compileCharacterSheetPrompt({
      name: '林晚', bible: fullCharacter, editablePrompt: '手持卷宗',
    })
    expect(compiled.layers.at(-1)).toEqual({
      key: 'user', label: '用户补充', text: '手持卷宗', present: true,
    })
    expect(compiled.prompt.endsWith('手持卷宗')).toBe(true)
    expect(compiled.prompt).toContain('深灰风衣')
    expect(compiled.missingLayers).not.toContain('user')
  })

  it('空圣经：coverage 不虚高、missingLayers 与 fix 给出修复路径', () => {
    const compiled = compileCharacterSheetPrompt({ name: '林晚', bible: '{}' })
    expect(compiled.ready).toBe(false)
    expect(compiled.coverage).toBe(20) // 仅固定层 composition/lighting/quality/negative
    expect(compiled.missingLayers).toEqual(['identity', 'appearance', 'wardrobe', 'style'])
    expect(compiled.fix).toContain('一键补全圣经')
    expect(compiled.fix).toContain('锚点词需 3-5 个（当前 0 个）')
    expect(compiled.prompt).toContain('林晚')
    expect(compiled.prompt).toContain('single character design sheet')
  })

  it('确定性：同一输入两次编译完全一致', () => {
    const input = { name: '林晚', bible: fullCharacter, projectStyle: '写实风' }
    expect(compileCharacterSheetPrompt(input)).toEqual(compileCharacterSheetPrompt(input))
  })
})

describe('compileScenePrompt', () => {
  it('完整场景：coverage 100、ready、负面含无人物约束', () => {
    const compiled = compileScenePrompt({
      name: '派出所大厅',
      bible: fullScene,
      colorScript: { primary: '藏青', secondary: '', accent: '', notes: '' },
      projectStyle: '都市悬疑写实风',
    })
    expect(compiled.coverage).toBe(100)
    expect(compiled.ready).toBe(true)
    expect(compiled.missingLayers).toEqual([])
    expect(compiled.prompt).toContain('老城区派出所大厅')
    expect(compiled.prompt).toContain('色温：偏冷')
    expect(compiled.negativePrompt).toContain('unwanted people')
    expect(compiled.negativePrompt).toContain('禁忌：不要现代电子屏')
  })

  it('空场景圣经：lighting 层缺失不臆造，fix 给修复路径', () => {
    const compiled = compileScenePrompt({ name: '小巷', bible: null })
    expect(compiled.ready).toBe(false)
    expect(compiled.coverage).toBe(15) // composition/quality/negative 固定层
    expect(compiled.missingLayers).toEqual(['identity', 'appearance', 'wardrobe', 'lighting', 'style'])
    expect(compiled.fix).toContain('一键补全圣经')
    const lighting = compiled.layers.find((l) => l.key === 'lighting')
    expect(lighting).toEqual({ key: 'lighting', label: '时间与光线', text: '', present: false })
  })
})

describe('characterDistinctiveness', () => {
  it('锚点词高度重叠的两人给出警告与建议', () => {
    const warnings = characterDistinctiveness([
      { id: 'a', name: '林晚', bible: fullCharacter },
      {
        id: 'b', name: '苏晴',
        bible: { ...fullCharacter, identity: '记者', anchorWords: ['高马尾', '红围巾', '相机'] },
      },
    ])
    expect(warnings).toHaveLength(1)
    expect(warnings[0].aId).toBe('a')
    expect(warnings[0].bId).toBe('b')
    expect(warnings[0].shared).toContain('高马尾')
    expect(warnings[0].shared).toContain('红围巾')
    expect(warnings[0].suggestion).toContain('区分度不足')
  })

  it('特征迥异的两人无警告；仅共享一个描述词无警告', () => {
    const warnings = characterDistinctiveness([
      { id: 'a', name: '林晚', bible: fullCharacter },
      {
        id: 'b', name: '老周',
        bible: {
          ...emptyCharacterBible(),
          hair: '花白寸头', wardrobe: '藏青夹克配布鞋', palette: '土黄与军绿',
          anchorWords: ['搪瓷杯', '布鞋', '花白寸头'],
        },
      },
      {
        id: 'c', name: '小吴',
        bible: { ...emptyCharacterBible(), hair: '黑色短发', anchorWords: ['眼镜', '双肩包', '格子衫'] },
      },
    ])
    expect(warnings).toEqual([])
  })

  it('空圣经角色之间不误报', () => {
    expect(characterDistinctiveness([
      { id: 'a', name: '甲', bible: null },
      { id: 'b', name: '乙', bible: '{}' },
    ])).toEqual([])
  })
})

describe('bibleSummary', () => {
  it('角色摘要拼 identity/face/hair/wardrobe/锚点词', () => {
    const summary = bibleSummary(fullCharacter)
    expect(summary).toContain('28岁女刑警')
    expect(summary).toContain('高马尾、红围巾、眉尾痣')
    expect(summary.length).toBeLessThanOrEqual(160)
  })

  it('场景摘要按字段形态判别；空圣经为空串', () => {
    expect(bibleSummary(fullScene)).toContain('老城区派出所大厅')
    expect(bibleSummary(JSON.stringify(fullScene))).toContain('清晨')
    expect(bibleSummary(null)).toBe('')
    expect(bibleSummary('{}')).toBe('')
  })

  it('超长摘要截断到 160 字内', () => {
    const summary = bibleSummary({ ...fullCharacter, face: '长'.repeat(300) })
    expect([...summary].length).toBeLessThanOrEqual(160)
    expect(summary.endsWith('…')).toBe(true)
  })
})

describe('parseAssetRefs / isAssetStale', () => {
  it('兼容扁平、嵌套、数组、JSON 字符串形态', () => {
    expect(parseAssetRefs({ a: 2, b: 1 })).toEqual({ a: 2, b: 1 })
    expect(parseAssetRefs('{"characters":{"a":2},"scenes":{"s":3}}')).toEqual({ a: 2, s: 3 })
    expect(parseAssetRefs([{ characterId: 'a', bibleVersion: 2 }, { id: 's', version: 1 }]))
      .toEqual({ a: 2, s: 1 })
    expect(parseAssetRefs('{}')).toEqual({})
    expect(parseAssetRefs(null)).toEqual({})
    expect(parseAssetRefs('bad')).toEqual({})
  })

  it('版本一致不过期，圣经更新后过期', () => {
    expect(isAssetStale({ a: 2 }, { a: 2 })).toBe(false)
    expect(isAssetStale({ a: 2 }, { a: 3 })).toBe(true)
    expect(isAssetStale('{"a":2}', [{ id: 'a', bibleVersion: 2 }])).toBe(false)
    expect(isAssetStale({ characters: { a: 1 } }, [{ id: 'a', bibleVersion: 2 }])).toBe(true)
  })

  it('未记录版本：当前为 0 不过期，圣经已建立（>0）则过期', () => {
    expect(isAssetStale('{}', { a: 0 })).toBe(false)
    expect(isAssetStale('{}', { a: 1 })).toBe(true)
    expect(isAssetStale({ a: 1 }, {})).toBe(false)
  })
})
