import { decodeModelSelection } from '@/lib/provider-models'
import type { AiCategory } from '@/lib/provider-presets'

export type ProviderSelection = { provider?: string; model?: string }

/** Pick the highest-priority explicit model choice for a generation request. */
export function selectGenerationModel(
  category: AiCategory,
  episodeLock?: unknown,
  projectLock?: unknown,
  requestSelection?: unknown,
  taskSelection?: ProviderSelection,
): ProviderSelection {
  const readLock = (value: unknown): ProviderSelection => {
    if (typeof value === 'string') {
      try { value = JSON.parse(value) } catch { return {} }
    }
    if (!value || typeof value !== 'object') return {}
    const encoded = (value as Record<string, unknown>)[category]
    return typeof encoded === 'string' ? decodeModelSelection(encoded) : {}
  }
  const episode = readLock(episodeLock)
  if (episode.provider || episode.model) return episode
  const project = readLock(projectLock)
  if (project.provider || project.model) return project
  const request = readLock(requestSelection)
  if (request.provider || request.model) return request
  return taskSelection ?? {}
}
