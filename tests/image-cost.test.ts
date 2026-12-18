import { describe, expect, it } from 'vitest'
import { estimateImageCost, formatMoney } from '@/lib/image-cost'

describe('image cost', () => {
  it('multiplies count by unit price', () => {
    expect(estimateImageCost(3, 0.05)).toBeCloseTo(0.15)
    expect(estimateImageCost(12, 0.2)).toBeCloseTo(2.4)
  })
  it('returns null when price unconfigured or invalid', () => {
    expect(estimateImageCost(3, null)).toBeNull()
    expect(estimateImageCost(3, undefined)).toBeNull()
    expect(estimateImageCost(0, 0.05)).toBeNull()
    expect(estimateImageCost(3, -1)).toBeNull()
  })
  it('formats money with currency', () => {
    expect(formatMoney(2.4, '¥')).toBe('¥2.40')
    expect(formatMoney(0.15)).toBe('¥0.15')
    expect(formatMoney(0.0005, '$')).toBe('$0.0005')
  })
})
