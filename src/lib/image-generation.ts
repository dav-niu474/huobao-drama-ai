export type ImagePurpose = 'character_portrait' | 'character_turnaround' | 'character_sheet' | 'prop_sheet' | 'scene' | 'storyboard' | 'actor_portrait'
export type ImageQuality = 'standard' | 'high'

export type ImageQualityAssessment = {
  score: number
  missing: string[]
  ready: boolean
}

export type CharacterAnchorInput = {
  appearance?: string | null
  visualFingerprint?: string | Record<string, unknown> | null
  lockedReferenceImage?: string | null
  imageUrl?: string | null
  sheetImageUrl?: string | null
  voiceStyle?: string | null
  voiceId?: string | null
}

const hasAny = (value: string, patterns: RegExp[]) => patterns.some((pattern) => pattern.test(value))

/** Assess the four inputs required before a character can become a reusable anchor. */
export function assessCharacterAnchor(character: CharacterAnchorInput): ImageQualityAssessment {
  const appearance = character.appearance?.trim() || ''
  let fingerprintText = ''
  if (typeof character.visualFingerprint === 'string') {
    try {
      const parsed = JSON.parse(character.visualFingerprint)
      if (parsed && typeof parsed === 'object') fingerprintText = Object.values(parsed as Record<string, unknown>).filter((value) => typeof value === 'string').join(' ')
    } catch {
      fingerprintText = character.visualFingerprint
    }
  } else if (character.visualFingerprint && typeof character.visualFingerprint === 'object') {
    fingerprintText = Object.values(character.visualFingerprint).filter((value) => typeof value === 'string').join(' ')
  }
  const visualText = `${appearance} ${fingerprintText}`.toLowerCase()
  const missing: string[] = []
  if (appearance.length < 8) missing.push('外貌描述')
  if (!hasAny(visualText, [/发型|头发|长发|短发|黑发|发色|刘海|马尾|辫子|hairstyle|hair/]) ||
      !hasAny(visualText, [/服装|衣着|穿着|外套|衬衫|裙|裤|服饰|clothing|outfit|costume|coat/]) ||
      !hasAny(visualText, [/标记|标志|特征|痣|疤|胎记|耳环|项链|眼镜|配饰|signature|distinctive|accessor/])) {
    missing.push('发型/服装/标记要素')
  }
  if (![character.lockedReferenceImage, character.imageUrl, character.sheetImageUrl].some((value) => typeof value === 'string' && value.trim())) missing.push('参考图或主图')
  if (![character.voiceStyle, character.voiceId].some((value) => typeof value === 'string' && value.trim())) missing.push('音色')
  return { score: Math.round((4 - missing.length) * 100 / 4), missing, ready: missing.length === 0 }
}

/** Check whether an editable image prompt carries the anchor elements needed for a stable generation. */
export function assessPromptCompleteness(prompt: string | null | undefined): ImageQualityAssessment {
  const value = prompt?.trim() || ''
  const missing: string[] = []
  if (value.length < 8) missing.push('描述')
  if (!hasAny(value, [/发型|头发|长发|短发|黑发|发色|刘海|马尾|辫子|hairstyle|hair/])) missing.push('发型')
  if (!hasAny(value, [/服装|衣着|穿着|外套|服饰|clothing|outfit|costume|coat/])) missing.push('服装')
  if (!hasAny(value, [/标记|标志|特征|痣|疤|胎记|配饰|signature|distinctive|accessor/])) missing.push('标记要素')
  return { score: Math.round((4 - missing.length) * 100 / 4), missing, ready: missing.length === 0 }
}

/** MIME types accepted by image upload/generation paths. */
export const IMAGE_MIME_WHITELIST = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'] as const
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024

export function isAllowedImageMimeType(mimeType: string): boolean {
  return (IMAGE_MIME_WHITELIST as readonly string[]).includes(mimeType.toLowerCase())
}

export type GeneratedImageQuality = {
  ok: boolean
  width?: number
  height?: number
  warnings: string[]
}

function imageBytes(data: Buffer | string): Buffer {
  if (Buffer.isBuffer(data)) return data
  const value = data.trim()
  const match = value.match(/^data:image\/[^;]+;base64,([\s\S]*)$/)
  return Buffer.from(match ? match[1] : value, 'base64')
}

function readJpegSize(buffer: Buffer): { width: number; height: number } | null {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return null
  let offset = 2
  while (offset + 9 < buffer.length) {
    if (buffer[offset] !== 0xff) { offset += 1; continue }
    const marker = buffer[offset + 1]
    offset += 2
    if (marker === 0xd8 || marker === 0xd9) continue
    if (offset + 2 > buffer.length) break
    const segmentLength = buffer.readUInt16BE(offset)
    if (segmentLength < 2 || offset + segmentLength > buffer.length) break
    const isSof = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)
    if (isSof && segmentLength >= 7) {
      return { height: buffer.readUInt16BE(offset + 3), width: buffer.readUInt16BE(offset + 5) }
    }
    offset += segmentLength
  }
  return null
}

function readImageSize(buffer: Buffer): { width: number; height: number } | null {
  if (buffer.length >= 24 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) && buffer.toString('ascii', 12, 16) === 'IHDR') {
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
  }
  return readJpegSize(buffer)
}

/** Validate generated image bytes without rejecting the image itself. */
export function checkGeneratedImageQuality(data: Buffer | string, opts: { targetRatio?: number } = {}): GeneratedImageQuality {
  const warnings: string[] = []
  let buffer: Buffer
  try {
    buffer = imageBytes(data)
  } catch {
    return { ok: false, warnings: ['无法解析图片数据'] }
  }
  if (buffer.length > MAX_IMAGE_BYTES) warnings.push('图片大小超过20MB')
  const size = readImageSize(buffer)
  if (!size || size.width <= 0 || size.height <= 0) {
    warnings.push('无法读取图片尺寸')
    return { ok: false, width: 0, height: 0, warnings }
  }
  const { width, height } = size
  if (width < 300 || height < 300 || width > 5760 || height > 5760) warnings.push('图片边长应在300至5760像素之间')
  const ratio = width / height
  if (ratio < 0.4 || ratio > 2.5) warnings.push('图片宽高比应在0.4至2.5之间')
  if (opts.targetRatio && Number.isFinite(opts.targetRatio) && Math.abs(ratio - opts.targetRatio) / opts.targetRatio > 0.35) {
    warnings.push('图片宽高比与目标比例偏差超过35%')
  }
  return { ok: warnings.length === 0, width, height, warnings }
}

export type ImagePromptInput = {
  purpose: ImagePurpose
  subject?: string
  description?: string
  anchors?: { hairstyle?: string; face?: string; clothing?: string; signature?: string }
  style?: string
  projectStyle?: string
  atmosphere?: string
  timeOfDay?: string
  spatialLayers?: string
  shot?: string
  editablePrompt?: string
}

const NEGATIVE: Record<ImagePurpose, string> = {
  character_portrait: 'blurry, low quality, distorted face, extra limbs, deformed hands, watermark, text, signature, inconsistent identity',
  character_turnaround: 'blurry, low quality, inconsistent face, inconsistent clothing, different person, extra limbs, watermark, text, labels, panel overlap',
  character_sheet: 'blurry, low quality, inconsistent proportions, inconsistent identity, extra limbs, watermark, text, signature, cluttered background',
  prop_sheet: 'blurry, low quality, inconsistent prop shape, inconsistent scale, hands, people, watermark, text, labels, cluttered background',
  scene: 'blurry, low quality, amateur composition, watermark, text overlay, unwanted people, distorted architecture',
  storyboard: 'blurry, low quality, inconsistent character, watermark, text overlay, malformed anatomy, unclear action',
  actor_portrait: 'blurry, low quality, distorted face, watermark, text, signature, inconsistent identity',
}

const COMPOSITION: Record<ImagePurpose, string> = {
  character_portrait: 'premium character key art, three-quarter portrait, clear face, intentional cinematic framing, refined key and rim lighting',
  character_turnaround: 'character turnaround, landscape canvas, three full-body views arranged left to right: front, side, back, identical scale and pose, clean neutral background',
  character_sheet: 'single character design sheet, left large headshot portrait close-up, right three full-body views front side back, same outfit and same scale, clean white or light background, no text labels or watermark',
  prop_sheet: 'single white-background prop design sheet, front side back views in one image at identical scale, plus close-up signature details, no hands, no people, no text or watermark',
  scene: 'cinematic establishing shot, foreground midground and background depth, deliberate wide composition, motivated natural lighting',
  storyboard: 'cinematic storyboard frame, readable action silhouette, intentional camera angle, coherent composition and lighting, only the listed characters appear, no extra people',
  actor_portrait: 'professional casting portrait, natural expression, clear face, studio quality portrait lighting',
}

export function buildImagePrompt(input: ImagePromptInput): string {
  const anchors = input.anchors ? Object.entries({
    hairstyle: input.anchors.hairstyle, face: input.anchors.face, clothing: input.anchors.clothing, signature: input.anchors.signature,
  }).filter(([, value]) => value?.trim()).map(([key, value]) => `${key}: ${value}`).join('; ') : ''
  const fields = [
    input.editablePrompt?.trim() || input.description?.trim() || input.subject?.trim(),
    anchors && `Identity anchors (preserve exactly across views): ${anchors}.`,
    input.shot,
    input.atmosphere && `Atmosphere: ${input.atmosphere}.`,
    input.timeOfDay && `Time of day: ${input.timeOfDay}.`,
    input.spatialLayers && `Spatial depth: ${input.spatialLayers}.`,
    input.projectStyle && `Series-wide visual style: ${input.projectStyle}.`,
    input.style && `Requested style: ${input.style}.`,
    COMPOSITION[input.purpose],
    'Polished professional production artwork, controlled lighting, strong visual hierarchy, coherent details.',
  ].filter(Boolean)
  return fields.join(' ')
}

/** Preserve structured visual traits when a usable image reference is unavailable. */
export function buildCharacterImageAnchors(appearance: string, visualFingerprint?: string | null) {
  let fingerprint: Record<string, unknown> = {}
  try {
    const parsed = visualFingerprint ? JSON.parse(visualFingerprint) : null
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) fingerprint = parsed
  } catch {
    // Keep the written appearance as a reliable fallback for legacy records.
  }
  const read = (...keys: string[]) => {
    for (const key of keys) {
      const value = fingerprint[key]
      if (typeof value === 'string' && value.trim()) return value.trim()
    }
    return ''
  }
  return {
    hairstyle: read('hairstyle', 'hairStyle', 'hair', 'hairColor') || appearance,
    face: read('face', 'facialFeatures', 'faceShape', 'eyes') || appearance,
    clothing: read('clothing', 'costume', 'outfit') || appearance,
    signature: read('signature', 'accessories', 'distinctiveFeatures', 'overall') || appearance,
  }
}

export function getImageNegativePrompt(purpose: ImagePurpose): string { return NEGATIVE[purpose] }

export const IMAGE_PURPOSE_PARAMETERS: Record<ImagePurpose, { width: number; height: number }> = {
  character_portrait: { width: 1024, height: 1536 },
  character_turnaround: { width: 1536, height: 1024 },
  character_sheet: { width: 1536, height: 1024 },
  prop_sheet: { width: 1536, height: 1024 },
  scene: { width: 1536, height: 1024 },
  storyboard: { width: 1536, height: 864 },
  actor_portrait: { width: 1024, height: 1536 },
}

export function getImageParameters(purpose: ImagePurpose, quality: ImageQuality = 'standard') {
  return { ...IMAGE_PURPOSE_PARAMETERS[purpose], quality }
}

export function estimateImageGenerationCost(count: number, unitPrice: number | null | undefined, quality: ImageQuality = 'standard', qualityFactor = 1.5): number | null {
  if (!Number.isFinite(count) || count <= 0 || unitPrice == null || !Number.isFinite(unitPrice) || unitPrice < 0) return null
  return count * unitPrice * (quality === 'high' ? qualityFactor : 1)
}
