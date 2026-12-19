import { describe, expect, it } from 'vitest'
import {
  parsePropBible,
  isPropBibleEmpty,
  assessPropBible,
  compilePropSheetPrompt,
  bibleSummary,
  parseAssetRefs,
  emptyPropBible,
} from '@/lib/asset-bible'
import { getImageParameters, getImageNegativePrompt } from '@/lib/image-generation'

const fullBible = {
  type: '民国黄铜怀表',
  materials: '黄铜表壳，玻璃表蒙，牛皮表链',
  scale: '掌心大小，直径约五厘米',
  palette: '做旧黄铜金配深棕',
  eraWear: '边缘氧化发暗，表链有使用痕迹',
  signatureDetails: '表盖刻有梅花纹，指针停在三点零七分',
  taboos: '不得出现现代电子屏幕',
}

describe('prop bible parse', () => {
  it('parses aliases and JSON strings', () => {
    const bible = parsePropBible(JSON.stringify({
      kind: '信物玉佩', material: '和田玉', size: '拇指大小',
      color: '青白色', wear: '包浆温润', signature: '刻有平安二字', taboo: '无裂纹',
    }))
    expect(bible).toEqual({
      type: '信物玉佩', materials: '和田玉', scale: '拇指大小',
      palette: '青白色', eraWear: '包浆温润',
      signatureDetails: '刻有平安二字', taboos: '无裂纹',
    })
  })

  it('legacy seeding does not fake completeness', () => {
    const bible = parsePropBible('{}', {
      description: '母亲遗留的平安符，红绳系着铜钱',
      category: '信物',
    })
    expect(bible.type).toBe('信物')
    expect(bible.signatureDetails).toContain('平安符')
    expect(assessPropBible(bible).ready).toBe(false)
    expect(isPropBibleEmpty(emptyPropBible())).toBe(true)
    expect(isPropBibleEmpty(bible)).toBe(false)
  })

  it('legacy category other does not seed type', () => {
    expect(parsePropBible(null, { category: 'other', description: '' }).type).toBe('')
  })
})

describe('prop bible assessment', () => {
  it('full bible is ready with score 100', () => {
    const assessment = assessPropBible(fullBible)
    expect(assessment).toEqual({ score: 100, missing: [], ready: true })
  })

  it('missing core fields block readiness and report keys', () => {
    const assessment = assessPropBible({ ...fullBible, materials: '', signatureDetails: '' })
    expect(assessment.ready).toBe(false)
    expect(assessment.missing).toContain('materials')
    expect(assessment.missing).toContain('signatureDetails')
  })
})

describe('prop sheet prompt compiler', () => {
  it('compiles layered white-background multi-angle sheet, taboos only in negative', () => {
    const compiled = compilePropSheetPrompt({
      name: '古董怀表',
      bible: fullBible,
      colorScript: { primary: '暖金', secondary: '深棕', accent: '梅红', notes: '' },
      projectStyle: '民国年代剧写实风',
      editablePrompt: '表链自然垂落',
    })
    expect(compiled.ready).toBe(true)
    expect(compiled.coverage).toBeGreaterThanOrEqual(90)
    expect(compiled.prompt).toContain('white-background prop design sheet')
    expect(compiled.prompt).toContain('front side back')
    expect(compiled.prompt).toContain('梅花纹')
    expect(compiled.prompt).toContain('全剧色彩脚本')
    expect(compiled.prompt).toContain('表链自然垂落')
    expect(compiled.prompt).not.toContain('不得出现现代电子屏幕')
    expect(compiled.negativePrompt).toContain('不得出现现代电子屏幕')
    expect(compiled.layers.map((layer) => layer.key)).toEqual([
      'identity', 'appearance', 'wardrobe', 'composition', 'lighting', 'style', 'quality', 'negative', 'user',
    ])
  })

  it('empty bible is not ready, coverage not inflated, fix gives repair path', () => {
    const compiled = compilePropSheetPrompt({ name: '无名道具', bible: '{}' })
    expect(compiled.ready).toBe(false)
    expect(compiled.coverage).toBeLessThan(40)
    expect(compiled.missingLayers).toContain('identity')
    expect(compiled.fix).toContain('一键补全圣经')
  })
})

describe('prop bible summary and asset refs', () => {
  it('summarizes prop bible without misdetecting as character/scene', () => {
    const summary = bibleSummary(fullBible)
    expect(summary).toContain('民国黄铜怀表')
    expect(summary).toContain('梅花纹')
  })

  it('parses props group and propId array refs', () => {
    expect(parseAssetRefs({ props: { 'prop-1': 2 }, characters: { 'char-1': 1 } }))
      .toEqual({ 'prop-1': 2, 'char-1': 1 })
    expect(parseAssetRefs([{ propId: 'prop-2', bibleVersion: 3 }])).toEqual({ 'prop-2': 3 })
  })

  it('prop_sheet image parameters are landscape sheet size', () => {
    expect(getImageParameters('prop_sheet')).toMatchObject({ width: 1536, height: 1024 })
    expect(getImageNegativePrompt('prop_sheet')).toContain('hands')
  })
})
