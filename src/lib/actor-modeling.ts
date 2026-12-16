export type ActorLike = Record<string, any>

export function parseActorModels<T extends ActorLike>(actor: T) {
  return {
    ...actor,
    appearanceModel: parseJson(actor.appearanceModel, {}),
    performanceModel: parseJson(actor.performanceModel, {}),
    voiceModel: parseJson(actor.voiceModel, {}),
    referenceImages: parseJson(actor.referenceImages, []),
    visualFingerprint: parseJson(actor.visualFingerprint, {}),
    tags: parseJson(actor.tags, []),
  }
}

function parseJson(value: unknown, fallback: any): any {
  if (typeof value !== 'string') return value ?? fallback
  try { return JSON.parse(value) } catch { return fallback }
}

export function actorCompleteness(actor: ActorLike): { score: number; missing: string[] } {
  const a = parseActorModels(actor)
  const checks: Array<[string, boolean]> = [
    ['name', Boolean(a.name?.trim())], ['gender', Boolean(a.gender)], ['ageRange', Boolean(a.ageRange)],
    ['height', Boolean(a.height)], ['bodyType', Boolean(a.bodyType)],
    ['appearanceModel.faceShape', Boolean(a.appearanceModel?.faceShape)],
    ['appearanceModel.hairstyle', Boolean(a.appearanceModel?.hairstyle)],
    ['appearanceModel.hairColor', Boolean(a.appearanceModel?.hairColor)],
    ['appearanceModel.skinTone', Boolean(a.appearanceModel?.skinTone)],
    ['appearanceModel.temperament', Array.isArray(a.appearanceModel?.temperament) && a.appearanceModel.temperament.length > 0],
    ['appearanceModel.signatureFeatures', Boolean(a.appearanceModel?.signatureFeatures)],
    ['performanceModel.personality', Boolean(a.performanceModel?.personality)],
    ['performanceModel.genres', Array.isArray(a.performanceModel?.genres) && a.performanceModel.genres.length > 0],
    ['performanceModel.emotions', Array.isArray(a.performanceModel?.emotions) && a.performanceModel.emotions.length > 0],
    ['performanceModel.dialogueStyle', Boolean(a.performanceModel?.dialogueStyle)],
    ['performanceModel.actingNotes', Boolean(a.performanceModel?.actingNotes)],
    ['voiceModel.voiceId', Boolean(a.voiceModel?.voiceId)],
    ['voiceModel.voiceStyle', Boolean(a.voiceModel?.voiceStyle)],
    ['voiceModel.speed', a.voiceModel?.speed !== undefined && a.voiceModel?.speed !== null && a.voiceModel?.speed !== ''],
    ['voiceModel.accent', Boolean(a.voiceModel?.accent)],
    ['referenceImages', Array.isArray(a.referenceImages) && a.referenceImages.length > 0],
  ]
  const missing = checks.filter(([, ok]) => !ok).map(([key]) => key)
  return { score: Math.round((checks.length - missing.length) * 100 / checks.length), missing }
}

export type ActorShotType = '正面' | '侧面' | '全身' | '表情'
export function buildActorImagePrompt(actor: ActorLike, shotType: ActorShotType): string {
  const a = parseActorModels(actor)
  const ap = a.appearanceModel || {}
  const details = [a.name, a.gender, a.ageRange, a.height, a.bodyType, ap.faceShape, ap.hairstyle, ap.hairColor, ap.skinTone, ...(ap.temperament || []), ap.signatureFeatures].filter(Boolean).join('，')
  const shot: Record<ActorShotType, string> = { 正面: '正面肖像，直视镜头，头肩构图', 侧面: '标准侧面肖像，清晰展示面部轮廓', 全身: '全身站姿，完整展示身材比例与服装', 表情: '表情组，展示自然且有辨识度的多种情绪' }
  return `AI演员定妆照，${shot[shotType]}。人物设定：${details}。保持人物身份与外形一致，背景简洁，专业影棚布光，写实高质量。`
}

export function actorToCharacterData(actor: ActorLike, roleName: string, role: string) {
  const a = parseActorModels(actor)
  const appearance = a.appearanceModel || {}
  const performance = a.performanceModel || {}
  const voice = a.voiceModel || {}
  const refs = a.referenceImages || []
  return {
    name: roleName, role, gender: a.gender || 'unknown', age: a.ageRange || '',
    appearance: [a.height, a.bodyType, appearance.faceShape, appearance.hairstyle, appearance.hairColor, appearance.skinTone, appearance.signatureFeatures].filter(Boolean).join('，'),
    personality: [performance.personality, performance.actingNotes].filter(Boolean).join('；'),
    voiceStyle: [voice.voiceStyle, voice.accent, voice.speed ? `语速${voice.speed}` : ''].filter(Boolean).join('，'),
    voiceId: voice.voiceId || null,
    imageUrl: refs.find((image: any) => image.label === '正面')?.url || refs[0]?.url || null,
    styleLock: Boolean(a.styleLock), visualFingerprint: typeof a.visualFingerprint === 'string' ? a.visualFingerprint : JSON.stringify(a.visualFingerprint || {}),
  }
}

/** Return the actor's front portrait as the preferred consistency anchor. */
export function actorAnchorImage(actor: ActorLike): string | undefined {
  const parsed = parseActorModels(actor)
  const images = Array.isArray(parsed.referenceImages) ? parsed.referenceImages : []
  const front = images.find((image: any) => image?.label === '正面' && typeof image.url === 'string' && image.url.trim())
  const first = images.find((image: any) => typeof image?.url === 'string' && image.url.trim())
  return front?.url || first?.url || undefined
}

/** Stable unsigned 32-bit seed for a drama/character pair. */
export function deriveConsistencySeed(dramaId: string, characterId: string): number {
  const input = `${dramaId}:${characterId}`
  let hash = 2166136261
  for (let index = 0; index < input.length; index++) {
    hash ^= input.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}
