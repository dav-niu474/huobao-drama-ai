export interface CharacterCardImages {
  sheetImageUrl?: string | null
  imageUrl?: string | null
  frontImageUrl?: string | null
  sideImageUrl?: string | null
  backImageUrl?: string | null
}
export interface CharacterCardView { label: string; url: string }
/**
 * 一张设定图定版（2026-12-19 用户）：角色默认只生成一张设定图
 * （头像特写+正/侧/背在同一张图内），它就是锚点。主区只显示这张；
 * 存量主图/三视图只进折叠的「存量图片」查看，不占主区、不引导再生成。
 */
export function resolveCharacterCardImages(char: CharacterCardImages): {
  hero: { url: string; kind: 'sheet' } | null
  legacy: CharacterCardView[]
} {
  const hero = char.sheetImageUrl ? { url: char.sheetImageUrl, kind: 'sheet' as const } : null
  const seen = new Set<string>(hero ? [hero.url] : [])
  const legacy: CharacterCardView[] = []
  for (const view of [
    { label: '存量主图', url: char.imageUrl || '' },
    { label: '存量正面', url: char.frontImageUrl || '' },
    { label: '存量侧面', url: char.sideImageUrl || '' },
    { label: '存量背面', url: char.backImageUrl || '' },
  ]) {
    if (!view.url || seen.has(view.url)) continue
    seen.add(view.url); legacy.push(view)
  }
  return { hero, legacy }
}
