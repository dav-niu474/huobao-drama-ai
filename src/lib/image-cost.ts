/** Pure helpers for image generation cost estimates. */
export function estimateImageCost(count: number, unitPrice: number | null | undefined): number | null {
  if (!Number.isFinite(count) || count <= 0) return null
  if (unitPrice === null || unitPrice === undefined || !Number.isFinite(unitPrice) || unitPrice < 0) return null
  return count * unitPrice
}
export function formatMoney(amount: number, currency?: string | null): string {
  const symbol = currency?.trim() || '¥'
  const rounded = amount >= 100 ? amount.toFixed(2) : amount >= 1 ? amount.toFixed(2) : amount.toFixed(4).replace(/0+$/, '').replace(/\.$/, '.0')
  return `${symbol}${rounded}`
}
