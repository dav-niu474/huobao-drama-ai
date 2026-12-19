import { describe, expect, it } from 'vitest'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import {
  ShotAssetPicker,
  ShotReferenceSummary,
  assetThumbUrl,
  isAssetAnchored,
  selectionFromStoryboard,
} from '@/components/episode/storyboard-seko/shot-asset-picker'
import { isValidIdListJson, parseIdList, serializeIdList, toggleId } from '@/lib/storyboard-asset-refs'

const characters = [
  { id: 'c1', name: '阿珍', sheetImageUrl: 'zhen-sheet.png', imageUrl: 'zhen-main.png', lockedReferenceImage: null },
  { id: 'c2', name: '阿强', sheetImageUrl: null, imageUrl: 'qiang-main.png', lockedReferenceImage: null },
  { id: 'c3', name: '路人甲', sheetImageUrl: null, imageUrl: null, lockedReferenceImage: null },
] as never[]
const scenes = [
  { id: 's1', location: '老茶馆', imageUrl: 'teahouse.png', lockedReferenceImage: 'teahouse-locked.png' },
  { id: 's2', location: '雨夜街口', imageUrl: null, lockedReferenceImage: null },
] as never[]
const props = [
  { id: 'p1', name: '玉佩', imageUrl: 'jade.png' },
  { id: 'p2', name: '油纸伞', imageUrl: null, sheetImageUrl: 'umbrella-sheet.png' },
] as never[]

function picker(sb: Record<string, unknown>) {
  return renderToStaticMarkup(
    React.createElement(ShotAssetPicker, {
      sb: sb as never,
      characters,
      scenes,
      props,
      onChange: () => {},
    })
  )
}

describe('storyboard asset refs helpers', () => {
  it('parses stored JSON id lists and tolerates legacy/malformed values', () => {
    expect(parseIdList('["c1","c2"]')).toEqual(['c1', 'c2'])
    expect(parseIdList(undefined)).toEqual([])
    expect(parseIdList(null)).toEqual([])
    expect(parseIdList('not-json')).toEqual([])
    expect(parseIdList('{"c1":1}')).toEqual([])
    expect(parseIdList('[1,"c1",null]')).toEqual(['c1'])
  })

  it('serializes deduped and toggles selection', () => {
    expect(serializeIdList(['c1', 'c1', 'c2'])).toBe('["c1","c2"]')
    expect(toggleId(['c1'], 'c2')).toEqual(['c1', 'c2'])
    expect(toggleId(['c1', 'c2'], 'c1')).toEqual(['c2'])
  })

  it('validates PATCH payloads', () => {
    expect(isValidIdListJson('["c1"]')).toBe(true)
    expect(isValidIdListJson('[]')).toBe(true)
    expect(isValidIdListJson('c1')).toBe(false)
    expect(isValidIdListJson('[1]')).toBe(false)
    expect(isValidIdListJson(['c1'])).toBe(false)
  })

  it('legacy storyboard without the new fields selects nothing', () => {
    expect(selectionFromStoryboard({ id: 'sb1' } as never)).toEqual({
      characterIds: [],
      sceneId: null,
      propIds: [],
    })
  })

  it('anchor = sheet or locked reference, not a loose image; thumb prefers sheet', () => {
    expect(isAssetAnchored({ sheetImageUrl: 'a.png' })).toBe(true)
    expect(isAssetAnchored({ lockedReferenceImage: 'a.png' })).toBe(true)
    expect(isAssetAnchored({ imageUrl: 'a.png' })).toBe(false)
    expect(isAssetAnchored({ referenceImageUrl: 'a.png' })).toBe(false)
    expect(assetThumbUrl({ sheetImageUrl: 'sheet.png', imageUrl: 'main.png' })).toBe('sheet.png')
    expect(assetThumbUrl({ lockedReferenceImage: 'locked.png', imageUrl: 'main.png' })).toBe('locked.png')
    expect(assetThumbUrl({ referenceImageUrl: 'ref.png', imageUrl: 'main.png' })).toBe('ref.png')
    expect(assetThumbUrl({})).toBeNull()
  })
})

describe('ShotAssetPicker render', () => {
  it('legacy shot: all groups listed, nothing selected, empty reference list, no warning', () => {
    const html = picker({ id: 'sb1' })
    for (const name of ['阿珍', '阿强', '路人甲', '老茶馆', '雨夜街口', '玉佩', '油纸伞']) {
      expect(html).toContain(name)
    }
    expect(html).toContain('本镜引用清单（0）')
    expect(html).toContain('尚未引用任何角色/场景/道具')
    expect(html).not.toContain('未定锚警告')
    expect(html).not.toContain('aria-pressed="true"')
    // sheet thumb wins over main image; locked scene thumb wins over plain
    expect(html).toContain('zhen-sheet.png')
    expect(html).not.toContain('zhen-main.png')
    expect(html).toContain('teahouse-locked.png')
    // no-image assets render a clean placeholder, never a collage
    expect(html).toContain('无设定图')
  })

  it('selected cards highlighted, unselected greyed, badges + list + unanchored warning', () => {
    const html = picker({
      id: 'sb1',
      characterIds: '["c1","c2"]',
      sceneId: 's1',
      propIds: '["p1"]',
    })
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(4)
    expect(html).toContain('border-lime-300')
    expect(html).toContain('opacity-50')
    expect(html).toContain('已定锚')
    expect(html).toContain('未定锚')
    expect(html).toContain('本镜引用清单（4）')
    // 阿强 (loose image only) and 玉佩 (no sheet yet) are cited but unanchored
    expect(html).toContain('未定锚警告：阿强、玉佩')
    expect(html).toContain('一致性可能漂移')
  })

  it('all cited assets anchored: no warning', () => {
    const html = picker({ id: 'sb1', characterIds: '["c1"]', sceneId: 's1', propIds: '["p2"]' })
    expect(html).toContain('本镜引用清单（3）')
    expect(html).not.toContain('未定锚警告')
  })
})

describe('ShotReferenceSummary render (list cards)', () => {
  it('legacy shot shows the not-cited hint', () => {
    const html = renderToStaticMarkup(
      React.createElement(ShotReferenceSummary, { sb: { id: 'sb1' } as never, characters, scenes, props })
    )
    expect(html).toContain('未引用角色/场景/道具')
  })

  it('cited assets show thumbs, names and unanchored count', () => {
    const html = renderToStaticMarkup(
      React.createElement(ShotReferenceSummary, {
        sb: { id: 'sb1', characterIds: '["c1","c2"]', sceneId: 's2', propIds: '[]' } as never,
        characters,
        scenes,
        props,
      })
    )
    expect(html).toContain('zhen-sheet.png')
    expect(html).toContain('引用 阿珍、阿强、雨夜街口')
    expect(html).toContain('2 未定锚')
  })
})
