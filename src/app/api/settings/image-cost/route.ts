import { NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth-helpers'
import { db } from '@/lib/db'
import { resolveProviderForGeneration } from '@/lib/ai-config/providers'

// GET /api/settings/image-cost - current image provider + unit price (no key).
// Same resolution as actual image generation (getActiveProviderForUser('image')).
// Price may have been saved on another category row of the same supplier
// (settings detail edits one record), so fall back to same-slug rows.
export async function GET(request: Request) {
  const auth = await requireAuth()
  if (auth.error) return auth.error
  const url = new URL(request.url)
  const provider = await resolveProviderForGeneration('image', {
    userId: auth.userId,
    episodeId: url.searchParams.get('episodeId') || undefined,
    dramaId: url.searchParams.get('dramaId') || undefined,
  })
  if (!provider) return NextResponse.json({ configured: false })
  let price = provider.imageUnitPrice ?? null
  let currency = provider.imagePriceCurrency || '¥'
  if (price === null) {
    const own = await db.userProvider.findFirst({ where: { userId: auth.userId, provider: provider.provider, imageUnitPrice: { not: null } } }).catch(() => null)
    const row = own ?? await db.aiProvider.findFirst({ where: { provider: provider.provider, imageUnitPrice: { not: null } } }).catch(() => null)
    if (row) { price = row.imageUnitPrice; currency = row.imagePriceCurrency || '¥' }
  }
  return NextResponse.json({
    configured: true,
    provider: provider.provider,
    name: provider.name,
    model: provider.model,
    imageUnitPrice: price,
    imagePriceCurrency: currency,
  })
}
