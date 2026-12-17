import type { Character, Scene, Prop } from '@/lib/store'
import { Mountain, Package, Users } from 'lucide-react'

// ── Types ──────────────────────────────────────────────────

export type AssetType = 'character' | 'scene' | 'prop'
export type TypeFilter = 'all' | AssetType
export type ViewMode = 'grid' | 'list'
export type SortKey = 'name' | 'type' | 'createdAt'

export interface UnifiedAsset {
  id: string
  name: string
  type: AssetType
  description: string
  imagePrompt: string | null
  imageUrl: string | null
  episodeIds: string
  createdAt: string
  // type-specific extra data
  raw: Character | Scene | Prop
}

export interface BatchProgress {
  current: number
  total: number
  active: boolean
}

// ── Color mapping ──────────────────────────────────────────

export const TYPE_COLORS: Record<AssetType, { bg: string; text: string; border: string; accent: string; icon: typeof Users }> = {
  character: { bg: 'bg-blue-500/10', text: 'text-blue-400', border: 'border-blue-500/30', accent: 'blue', icon: Users },
  scene: { bg: 'bg-emerald-500/10', text: 'text-emerald-400', border: 'border-emerald-500/30', accent: 'emerald', icon: Mountain },
  prop: { bg: 'bg-orange-500/10', text: 'text-orange-400', border: 'border-orange-500/30', accent: 'orange', icon: Package },
}

export const TYPE_LABELS: Record<AssetType, string> = {
  character: '角色',
  scene: '场景',
  prop: '道具',
}

