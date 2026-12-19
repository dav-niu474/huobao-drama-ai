/**
 * 参考图锁定共享规则（角色/场景/道具同源）：
 * - 上传参考图即锁定（styleLock=true）；解锁只关 styleLock，保留参考图可重新锁定。
 * - 生成时只有 styleLock=true 的 lockedReferenceImage 作参考输入（edits），
 *   且排在调用方临时参考图之前；未锁定的存量参考图不静默参与生成。
 * - 可用形态与存量数据一致：data:image/、http(s)://（含 Blob）、/api/files/（含 db/）。
 *   其它相对路径上游无法读取，过滤掉而不是假装已用作参考。
 */
export interface ReferenceLockState {
  styleLock?: boolean | null
  lockedReferenceImage?: string | null
}

export function isUsableReferenceImageUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false
  const value = url.trim()
  return value.startsWith('data:image/')
    || value.startsWith('http://')
    || value.startsWith('https://')
    || value.startsWith('/api/files/')
}

/** 已锁定且形态可用的参考图；未锁定/空/形态不可用一律返回 null。 */
export function lockedReferenceImageOf(entity: ReferenceLockState | null | undefined): string | null {
  if (!entity?.styleLock) return null
  return isUsableReferenceImageUrl(entity.lockedReferenceImage)
    ? entity.lockedReferenceImage.trim()
    : null
}

/** 按优先级合并参考图：过滤不可用形态、去空白、去重保序。 */
export function mergeReferenceImages(
  ...groups: Array<string | null | undefined | Array<string | null | undefined>>
): string[] {
  const merged: string[] = []
  const seen = new Set<string>()
  for (const group of groups) {
    const urls = Array.isArray(group) ? group : [group]
    for (const url of urls) {
      if (!isUsableReferenceImageUrl(url)) continue
      const value = url.trim()
      if (seen.has(value)) continue
      seen.add(value)
      merged.push(value)
    }
  }
  return merged
}

/** 成本弹窗明示文案：锁定参考图作生成输入、不增加生成张数；未锁定明确不参与。 */
export function referenceLockNotice(entity: ReferenceLockState | null | undefined): string | undefined {
  if (lockedReferenceImageOf(entity)) {
    return '将以已锁定参考图作生成输入，仍按预计张数计费，不额外增加张数'
  }
  if (entity?.lockedReferenceImage?.trim()) {
    return '参考图未锁定，本次不作生成输入'
  }
  return undefined
}

/** 批量生成时的成本弹窗明示文案。 */
export function batchReferenceLockNotice(entities: ReferenceLockState[]): string | undefined {
  const locked = entities.filter((entity) => lockedReferenceImageOf(entity)).length
  if (locked === 0) return undefined
  return `其中 ${locked} 项将以已锁定参考图作生成输入，仍按预计张数计费，不额外增加张数`
}
