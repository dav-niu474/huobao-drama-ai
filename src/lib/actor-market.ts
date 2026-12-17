export type ActorMarketItem = {
  name?: string | null
  ageRange?: string | null
  tags?: string[] | null
  appearanceModel?: { temperament?: string[] | null } | null
  completeness?: { score?: number | null } | number | null
  createdAt?: string | Date | null
  updatedAt?: string | Date | null
  [key: string]: unknown
}

function actorTags(actor: ActorMarketItem): string[] {
  const tags = Array.isArray(actor.tags) ? actor.tags : []
  const temperament = Array.isArray(actor.appearanceModel?.temperament)
    ? actor.appearanceModel.temperament
    : []
  return [...tags, ...temperament].filter((tag): tag is string => typeof tag === 'string')
}

function scoreOf(actor: ActorMarketItem): number {
  const value = typeof actor.completeness === 'number'
    ? actor.completeness
    : actor.completeness?.score
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function dateValue(value: string | Date | null | undefined): number {
  if (!value) return 0
  const time = value instanceof Date ? value.getTime() : Date.parse(value)
  return Number.isFinite(time) ? time : 0
}

export function filterActors<T extends ActorMarketItem>(
  actors: T[],
  options: { q?: string; tag?: string } = {},
): T[] {
  const q = options.q?.trim().toLocaleLowerCase() ?? ''
  const tag = options.tag?.trim().toLocaleLowerCase() ?? ''
  return actors.filter((actor) => {
    const tags = actorTags(actor)
    const haystack = [actor.name, actor.ageRange, ...tags]
      .filter(Boolean)
      .join(' ')
      .toLocaleLowerCase()
    const matchesQuery = !q || haystack.includes(q)
    const matchesTag = !tag || tags.some((item) => item.toLocaleLowerCase() === tag)
    return matchesQuery && matchesTag
  })
}

export function sortActors<T extends ActorMarketItem>(
  actors: T[],
  by: 'completeness' | 'newest',
): T[] {
  return [...actors].sort((a, b) => {
    if (by === 'completeness') return scoreOf(b) - scoreOf(a)
    return dateValue(b.updatedAt ?? b.createdAt) - dateValue(a.updatedAt ?? a.createdAt)
  })
}

export function completenessLabel(n: number): string {
  const score = Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 0
  if (score >= 90) return '资料完整'
  if (score >= 70) return '较为完整'
  if (score >= 40) return '资料待完善'
  return '资料不足'
}
