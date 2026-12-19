import { describe, expect, it } from 'vitest'
import { resolveCharacterCardImages } from '@/lib/character-card-images'

describe('one sheet image is the anchor (2026-12-19)', () => {
  it('hero is only the sheet; legacy main/views go to collapsed legacy', () => {
    const r = resolveCharacterCardImages({ sheetImageUrl: 'sheet.png', imageUrl: 'main.png', frontImageUrl: 'front.png', sideImageUrl: 'side.png', backImageUrl: 'back.png' })
    expect(r.hero).toEqual({ url: 'sheet.png', kind: 'sheet' })
    expect(r.legacy.map((v) => v.url)).toEqual(['main.png', 'front.png', 'side.png', 'back.png'])
  })
  it('legacy without sheet: no hero (clean empty state), old images only in legacy', () => {
    const r = resolveCharacterCardImages({ sheetImageUrl: null, imageUrl: 'main.png', frontImageUrl: 'front.png', sideImageUrl: 'side.png', backImageUrl: 'back.png' })
    expect(r.hero).toBeNull()
    expect(r.legacy.map((v) => v.url)).toEqual(['main.png', 'front.png', 'side.png', 'back.png'])
  })
  it('dedupes legacy against sheet (imageUrl synced to sheet)', () => {
    const r = resolveCharacterCardImages({ sheetImageUrl: 'sheet.png', imageUrl: 'sheet.png', frontImageUrl: 'front.png' })
    expect(r.legacy.map((v) => v.url)).toEqual(['front.png'])
  })
  it('empty character', () => {
    expect(resolveCharacterCardImages({})).toEqual({ hero: null, legacy: [] })
  })
})
