'use client'

import { useState } from 'react'
import { AlertTriangle, Check, ImageOff } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Character, Prop, Scene, Storyboard } from '@/lib/store'
import { parseIdList, serializeIdList, toggleId } from '@/lib/storyboard-asset-refs'

// ── Per-shot asset reference picker ─────────────────────────────
// Each shot explicitly cites characters (multi), one scene (single)
// and props (multi). Cards show the anchor sheet / locked reference
// thumbnail when present, else the plain image, else a placeholder.
// "已定锚" = has a character/scene/prop sheet or a locked reference
// image; a plain unlocked image does not count as anchored.
// Selecting never triggers generation — it only persists the ids.

export type ShotAssetKind = 'character' | 'scene' | 'prop'

export interface ShotAssetOption {
  id: string
  name: string
  thumbUrl: string | null
  anchored: boolean
}

type AnchorFields = {
  sheetImageUrl?: string | null
  lockedReferenceImage?: string | null
  referenceImageUrl?: string | null
  imageUrl?: string | null
}

/** Thumbnail priority: anchor sheet > locked reference > uploaded reference > plain image. */
export function assetThumbUrl(asset: AnchorFields): string | null {
  return asset.sheetImageUrl || asset.lockedReferenceImage || asset.referenceImageUrl || asset.imageUrl || null
}

/** Anchored only by a sheet or a locked reference — not by a loose image. */
export function isAssetAnchored(asset: AnchorFields): boolean {
  return Boolean(asset.sheetImageUrl || asset.lockedReferenceImage)
}

export function characterOption(c: Character): ShotAssetOption {
  return { id: c.id, name: c.name, thumbUrl: assetThumbUrl(c), anchored: isAssetAnchored(c) }
}

export function sceneOption(s: Scene): ShotAssetOption {
  return { id: s.id, name: s.location, thumbUrl: assetThumbUrl(s), anchored: isAssetAnchored(s) }
}

export function propOption(p: Prop): ShotAssetOption {
  return { id: p.id, name: p.name, thumbUrl: assetThumbUrl(p), anchored: isAssetAnchored(p) }
}

export interface ShotSelection {
  characterIds: string[]
  sceneId: string | null
  propIds: string[]
}

export function selectionFromStoryboard(sb: Storyboard): ShotSelection {
  return {
    characterIds: parseIdList(sb.characterIds),
    sceneId: sb.sceneId ?? null,
    propIds: parseIdList(sb.propIds),
  }
}

const KIND_LABEL: Record<ShotAssetKind, string> = { character: '角色', scene: '场景', prop: '道具' }

function AnchorBadge({ anchored }: { anchored: boolean }) {
  return (
    <span
      className={cn(
        'rounded-full px-1.5 py-px text-[9px] font-medium leading-4',
        anchored
          ? 'bg-emerald-400/15 text-emerald-300'
          : 'bg-amber-400/15 text-amber-300'
      )}
    >
      {anchored ? '已定锚' : '未定锚'}
    </span>
  )
}

function AssetCard({
  option,
  selected,
  onToggle,
}: {
  option: ShotAssetOption
  selected: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      title={`${option.name}（${option.anchored ? '已定锚' : '未定锚'}）`}
      onClick={onToggle}
      className={cn(
        'relative flex min-w-0 flex-col overflow-hidden rounded-lg border text-left transition',
        selected
          ? 'border-lime-300 ring-1 ring-lime-300/60'
          : 'border-neutral-800 opacity-50 grayscale-[35%] hover:opacity-80 hover:grayscale-0'
      )}
    >
      <span className="relative block aspect-square w-full bg-neutral-800">
        {option.thumbUrl ? (
          <img src={option.thumbUrl} alt={option.name} loading="lazy" className="size-full object-cover" />
        ) : (
          <span className="flex size-full flex-col items-center justify-center gap-1 text-neutral-600">
            <ImageOff className="size-4" />
            <span className="text-[9px]">无设定图</span>
          </span>
        )}
        {selected && (
          <span className="absolute right-1 top-1 flex size-4 items-center justify-center rounded-full bg-lime-300 text-neutral-950">
            <Check className="size-3" />
          </span>
        )}
      </span>
      <span className="flex w-full min-w-0 flex-col gap-1 bg-neutral-950/70 px-1.5 py-1">
        <span className="truncate text-[10px] font-medium text-neutral-200">{option.name}</span>
        <AnchorBadge anchored={option.anchored} />
      </span>
    </button>
  )
}

function AssetGroup({
  kind,
  options,
  selectedIds,
  onToggle,
  hint,
}: {
  kind: ShotAssetKind
  options: ShotAssetOption[]
  selectedIds: string[]
  onToggle: (id: string) => void
  hint: string
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline gap-2">
        <h5 className="text-[11px] font-semibold text-neutral-300">{KIND_LABEL[kind]}</h5>
        <span className="text-[9px] text-neutral-600">{hint}</span>
      </div>
      {options.length === 0 ? (
        <p className="text-[10px] text-neutral-600">暂无{KIND_LABEL[kind]} — 先在设定页提取/添加</p>
      ) : (
        <div className="grid grid-cols-3 gap-1.5">
          {options.map((o) => (
            <AssetCard key={o.id} option={o} selected={selectedIds.includes(o.id)} onToggle={() => onToggle(o.id)} />
          ))}
        </div>
      )}
    </div>
  )
}

export interface ShotAssetPickerProps {
  sb: Storyboard
  characters: Character[]
  scenes: Scene[]
  props: Prop[]
  onChange: (patch: Partial<Storyboard>) => void
}

export function ShotAssetPicker({ sb, characters, scenes, props, onChange }: ShotAssetPickerProps) {
  // Local selection for instant feedback; parent persists via onChange.
  // Remount per shot (dialog keys content by sb.id) reseeds from stored ids.
  const [selection, setSelection] = useState<ShotSelection>(() => selectionFromStoryboard(sb))

  const charOptions = characters.map(characterOption)
  const sceneOptions = scenes.map(sceneOption)
  const propOptions = props.map(propOption)

  const apply = (next: ShotSelection, patch: Partial<Storyboard>) => {
    setSelection(next)
    onChange(patch)
  }

  const cited: Array<{ kind: ShotAssetKind; option: ShotAssetOption }> = [
    ...charOptions.filter((o) => selection.characterIds.includes(o.id)).map((option) => ({ kind: 'character' as const, option })),
    ...sceneOptions.filter((o) => o.id === selection.sceneId).map((option) => ({ kind: 'scene' as const, option })),
    ...propOptions.filter((o) => selection.propIds.includes(o.id)).map((option) => ({ kind: 'prop' as const, option })),
  ]
  const unanchored = cited.filter((c) => !c.option.anchored)

  return (
    <div className="space-y-3">
      <AssetGroup
        kind="character"
        options={charOptions}
        selectedIds={selection.characterIds}
        hint="可多选"
        onToggle={(id) => {
          const characterIds = toggleId(selection.characterIds, id)
          apply({ ...selection, characterIds }, { characterIds: serializeIdList(characterIds) })
        }}
      />
      <AssetGroup
        kind="scene"
        options={sceneOptions}
        selectedIds={selection.sceneId ? [selection.sceneId] : []}
        hint="单选，再点一次取消"
        onToggle={(id) => {
          const sceneId = selection.sceneId === id ? null : id
          apply({ ...selection, sceneId }, { sceneId })
        }}
      />
      <AssetGroup
        kind="prop"
        options={propOptions}
        selectedIds={selection.propIds}
        hint="可多选"
        onToggle={(id) => {
          const propIds = toggleId(selection.propIds, id)
          apply({ ...selection, propIds }, { propIds: serializeIdList(propIds) })
        }}
      />

      {/* 引用清单预览 */}
      <div className="rounded-lg border border-neutral-800 bg-neutral-950/60 p-2.5">
        <h5 className="mb-1.5 text-[11px] font-semibold text-neutral-300">
          本镜引用清单（{cited.length}）
        </h5>
        {cited.length === 0 ? (
          <p className="text-[10px] leading-4 text-neutral-500">
            尚未引用任何角色/场景/道具 — 点选上方卡片锁定本镜的参考资产，生成时将按此清单引用锚点。
          </p>
        ) : (
          <ul className="space-y-1">
            {cited.map(({ kind, option }) => (
              <li key={`${kind}-${option.id}`} className="flex items-center gap-2 text-[11px] text-neutral-300">
                <span className="shrink-0 rounded bg-neutral-800 px-1 py-px text-[9px] text-neutral-400">
                  {KIND_LABEL[kind]}
                </span>
                <span className="min-w-0 flex-1 truncate">{option.name}</span>
                <AnchorBadge anchored={option.anchored} />
              </li>
            ))}
          </ul>
        )}
        {unanchored.length > 0 && (
          <p className="mt-2 flex items-start gap-1.5 rounded-md bg-amber-400/10 px-2 py-1.5 text-[10px] leading-4 text-amber-200">
            <AlertTriangle className="mt-px size-3.5 shrink-0" />
            <span>
              未定锚警告：{unanchored.map((c) => c.option.name).join('、')}
              尚无设定图/锁定参考图，生成时一致性可能漂移 — 建议先在设定页为其生成或锁定设定图。
            </span>
          </p>
        )}
      </div>
    </div>
  )
}

/** Compact per-shot reference summary for the storyboard list cards. */
export function ShotReferenceSummary({
  sb,
  characters,
  scenes,
  props,
}: {
  sb: Storyboard
  characters: Character[]
  scenes: Scene[]
  props: Prop[]
}) {
  const selection = selectionFromStoryboard(sb)
  const cited: ShotAssetOption[] = [
    ...characters.filter((c) => selection.characterIds.includes(c.id)).map(characterOption),
    ...scenes.filter((s) => s.id === selection.sceneId).map(sceneOption),
    ...props.filter((p) => selection.propIds.includes(p.id)).map(propOption),
  ]
  if (cited.length === 0) {
    return <p className="mt-1.5 text-[10px] text-neutral-600">未引用角色/场景/道具</p>
  }
  const unanchoredCount = cited.filter((o) => !o.anchored).length
  return (
    <div className="mt-1.5 flex items-center gap-1.5">
      <div className="flex -space-x-1.5">
        {cited.slice(0, 6).map((o) =>
          o.thumbUrl ? (
            <img
              key={o.id}
              src={o.thumbUrl}
              alt={o.name}
              title={`${o.name}（${o.anchored ? '已定锚' : '未定锚'}）`}
              loading="lazy"
              className={cn(
                'size-6 rounded-full border object-cover',
                o.anchored ? 'border-emerald-400/60' : 'border-amber-400/70'
              )}
            />
          ) : (
            <span
              key={o.id}
              title={`${o.name}（未定锚）`}
              className="flex size-6 items-center justify-center rounded-full border border-amber-400/70 bg-neutral-800 text-[9px] text-neutral-400"
            >
              {o.name.slice(0, 1)}
            </span>
          )
        )}
      </div>
      <span className="min-w-0 truncate text-[10px] text-neutral-500">
        引用 {cited.map((o) => o.name).join('、')}
      </span>
      {unanchoredCount > 0 && (
        <span className="flex shrink-0 items-center gap-0.5 text-[10px] text-amber-300">
          <AlertTriangle className="size-3" />
          {unanchoredCount} 未定锚
        </span>
      )}
    </div>
  )
}
