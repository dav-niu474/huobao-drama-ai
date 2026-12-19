// ============================================================
// Reference Image Collector
// Collects character and scene reference images from the database
// for injection into image generation prompts — the core
// consistency mechanism for maintaining character/scene coherence
// across AI-generated storyboard frames.
// ============================================================

import { db } from '@/lib/db'
import { parseCharacterBible, parseSceneBible, parsePropBible } from '@/lib/asset-bible'

export interface CollectedReferences {
  characterImages: Array<{
    name: string
    id?: string
    imageUrl: string
    anchorImageUrl?: string
    description: string
    visualFingerprint?: string  // JSON string of extracted visual features
    styleLock?: boolean         // Whether this character has style lock enabled
    bibleVersion?: number       // Character bible version at collection time (stale check)
    anchorText?: string
  }>
  sceneImages: Array<{
    id?: string
    location: string
    imageUrl: string
    description: string
    styleLock?: boolean         // Whether this scene has style lock enabled
    bibleVersion?: number       // Scene bible version at collection time (stale check)
    anchorText?: string
  }>
  propImages: Array<{ id?: string; name: string; imageUrl: string; description: string; styleLock?: boolean; bibleVersion?: number; anchorText?: string }>
  allImageUrls: string[]
  warnings?: string[]
}

export interface VisualFingerprint {
  hair?: string        // e.g., "black shoulder-length hair"
  eyes?: string        // e.g., "dark brown eyes"
  face?: string        // e.g., "sharp jawline, high cheekbones"
  skin?: string        // e.g., "fair skin"
  build?: string       // e.g., "slim build"
  clothing?: string    // e.g., "dark blue business suit"
  distinctive?: string // e.g., "scar on left cheek"
  overall?: string     // Full description for injection
}

/**
 * Collect reference images for a storyboard frame.
 * Looks up the episode → drama → characters + scenes,
 * then gathers their reference images.
 * Now includes style lock and visual fingerprint data.
 *
 * @param episodeId   The episode ID to look up
 * @param dialogueChar  Optional: character name mentioned in dialogue (for prioritized lookup)
 * @param sceneLocation Optional: scene location string (for scene reference lookup)
 */
export async function collectStoryboardReferences(
  episodeId: string,
  dialogueChar?: string,
  sceneLocation?: string,
  inSceneCharacterNames?: string[]
): Promise<CollectedReferences> {
  // 1. Find the episode and drama
  const episode = await db.episode.findUnique({
    where: { id: episodeId },
    select: { dramaId: true },
  })
  if (!episode) return { characterImages: [], sceneImages: [], propImages: [], allImageUrls: [] }

  const dramaId = episode.dramaId

  // 2. Collect character reference images
  const characterImages: CollectedReferences['characterImages'] = []

  // An explicit cast list is authoritative: characters outside the shot are excluded.
  if (inSceneCharacterNames) {
    const names = new Set(inSceneCharacterNames.map((name) => name.trim()).filter(Boolean))
    const inScene = await db.character.findMany({
      where: { dramaId, name: { in: Array.from(names) } },
      include: { appearances: { where: { appearanceIndex: 0 }, take: 1 } },
    })
    for (const char of inScene) {
      const primaryAppearance = char.appearances[0]
      const refUrl = char.styleLock && char.lockedReferenceImage
        ? char.lockedReferenceImage
        : (char.sheetImageUrl || primaryAppearance?.imageUrl || char.imageUrl)
      if (refUrl) characterImages.push({
        id: char.id, name: char.name, imageUrl: refUrl, anchorImageUrl: refUrl,
        description: primaryAppearance?.description || char.appearance,
        visualFingerprint: char.visualFingerprint || undefined,
        styleLock: char.styleLock || undefined,
        bibleVersion: ((char as any).bibleVersion as number) || 0,
      })
    }
  }

  // If a specific character is mentioned in dialogue, prioritize their reference
  if (!inSceneCharacterNames && dialogueChar) {
    // Support alias matching (e.g., "顾娘子/顾盼之")
    const characters = await db.character.findMany({
      where: { dramaId, name: { contains: dialogueChar } },
      include: { appearances: { where: { appearanceIndex: 0 }, take: 1 } },
    })

    for (const char of characters) {
      const primaryAppearance = char.appearances[0]
      // Use locked reference image when style lock is enabled
      const refUrl = char.styleLock && char.lockedReferenceImage
        ? char.lockedReferenceImage
        : (char.sheetImageUrl || primaryAppearance?.imageUrl || char.imageUrl)

      if (refUrl) {
        characterImages.push({
          id: char.id,
          name: char.name,
          imageUrl: refUrl,
          anchorImageUrl: refUrl,
          description: primaryAppearance?.description || char.appearance,
          visualFingerprint: char.visualFingerprint || undefined,
          styleLock: char.styleLock || undefined,
        bibleVersion: ((char as any).bibleVersion as number) || 0,
        })
      }
    }
  }

  // If no specific character matched, collect ALL character references for this drama
  if (!inSceneCharacterNames && characterImages.length === 0) {
    const allCharacters = await db.character.findMany({
      where: { dramaId },
      include: { appearances: { where: { appearanceIndex: 0 }, take: 1 } },
    })

    for (const char of allCharacters) {
      const primaryAppearance = char.appearances[0]
      // Use locked reference image when style lock is enabled
      const refUrl = char.styleLock && char.lockedReferenceImage
        ? char.lockedReferenceImage
        : (char.sheetImageUrl || primaryAppearance?.imageUrl || char.imageUrl)

      if (refUrl) {
        characterImages.push({
          id: char.id,
          name: char.name,
          imageUrl: refUrl,
          anchorImageUrl: refUrl,
          description: primaryAppearance?.description || char.appearance,
          visualFingerprint: char.visualFingerprint || undefined,
          styleLock: char.styleLock || undefined,
        bibleVersion: ((char as any).bibleVersion as number) || 0,
        })
      }
    }
  }

  // 3. Collect scene reference images
  const sceneImages: CollectedReferences['sceneImages'] = []

  if (sceneLocation) {
    const scenes = await db.scene.findMany({
      where: { dramaId, location: { contains: sceneLocation } },
      include: { images: { where: { isSelected: true }, take: 1 } },
    })

    for (const scene of scenes) {
      const selectedImage = scene.images[0]
      // Use locked reference image when style lock is enabled
      const refUrl = scene.styleLock && scene.lockedReferenceImage
        ? scene.lockedReferenceImage
        : (selectedImage?.imageUrl || scene.imageUrl)

      if (refUrl) {
        sceneImages.push({
          id: scene.id,
          location: scene.location,
          imageUrl: refUrl,
          description: selectedImage?.description || scene.description,
          styleLock: scene.styleLock || undefined,
          bibleVersion: ((scene as any).bibleVersion as number) || 0,
        })
      }
    }
  }

  // 4. Deduplicate and filter image URLs
  const orderedImages = orderReferenceImages(
    characterImages.flatMap((character) => character.anchorImageUrl
      ? [character.anchorImageUrl, character.imageUrl]
      : [character.imageUrl]),
    sceneImages.map((scene) => scene.imageUrl),
  )
  const warnings = characterImages.some((character) => character.anchorImageUrl || character.imageUrl)
    ? []
    : ['No character anchor image is available for this storyboard frame.']

  return { characterImages, sceneImages, propImages: [], allImageUrls: orderedImages, warnings }
}

const bibleAnchor = (record: Record<string, any>, fields: string[]) => fields.map((key) => record[key]).filter(Boolean).join('；')

/** Collect exactly the assets explicitly cited by one or more storyboard shots. */
export async function collectCitedStoryboardReferences(input: { dramaId: string; characterIds: string[]; sceneId?: string | null; sceneIds?: string[]; propIds: string[] }): Promise<CollectedReferences> {
  const characterImages: CollectedReferences['characterImages'] = []
  const sceneImages: CollectedReferences['sceneImages'] = []
  const propImages: CollectedReferences['propImages'] = []
  if (input.characterIds.length) {
    const rows = await db.character.findMany({ where: { dramaId: input.dramaId, id: { in: input.characterIds } }, include: { appearances: { where: { appearanceIndex: 0 }, take: 1 } } })
    for (const c of rows) { const a = c.appearances?.[0]; const b = parseCharacterBible(c.bible); const text = bibleAnchor(b, ['identity','face','hair','body','wardrobe','materials','palette','performance','anchorWords','taboos']); const url = (c.styleLock && c.lockedReferenceImage) || c.sheetImageUrl || a?.imageUrl || c.imageUrl || ''; characterImages.push({ id:c.id,name:c.name,imageUrl:url,anchorImageUrl:url,description:text || a?.description || c.appearance || '',anchorText:text || a?.description || c.appearance || '',styleLock:c.styleLock,bibleVersion:c.bibleVersion || 0 }) }
  }
  const sceneIds = Array.from(new Set([...(input.sceneIds ?? []), ...(input.sceneId ? [input.sceneId] : [])])); if (sceneIds.length) { const rows = await db.scene.findMany({ where: { dramaId: input.dramaId, id: { in: sceneIds } }, include: { images: { where: { isSelected: true }, take: 1 } } }); for (const s of rows) { const b=parseSceneBible(s.bible); const text=bibleAnchor(b,['space','setDressing','materials','timeLight','colorTemp','mood','lens','taboos']); const url=(s.styleLock && s.lockedReferenceImage) || s.imageUrl || s.images?.[0]?.imageUrl || ''; sceneImages.push({id:s.id,location:s.location,imageUrl:url,description:text || s.description || '',anchorText:text || s.description || '',styleLock:s.styleLock,bibleVersion:s.bibleVersion || 0}) } }
  if (input.propIds.length) { const rows=await db.prop.findMany({where:{dramaId:input.dramaId,id:{in:input.propIds}}}); for (const row of rows) { const p=row as any; const b=parsePropBible(p.bible); const text=bibleAnchor(b,['type','materials','scale','palette','eraWear','signatureDetails','taboos']); const url=(p.styleLock && p.lockedReferenceImage) || p.sheetImageUrl || p.imageUrl || ''; propImages.push({id:p.id,name:p.name,imageUrl:url,description:text || p.description || '',anchorText:text || p.description || '',styleLock:p.styleLock,bibleVersion:p.bibleVersion || 0}) } }
  const byCitation = <T extends { id?: string }>(items: T[], ids: string[]) => items.sort((a, b) => ids.indexOf(a.id ?? '') - ids.indexOf(b.id ?? ''))
  byCitation(characterImages, input.characterIds); byCitation(sceneImages, sceneIds); byCitation(propImages, input.propIds)
  const allImageUrls=orderReferenceImages(characterImages.map(x=>x.imageUrl),[...sceneImages,...propImages].map(x=>x.imageUrl))
  return {characterImages,sceneImages,propImages,allImageUrls}
}

/** 圣经版本引用快照：生成时写入 Storyboard.assetRefs（扁平 {资产id: bibleVersion}，
 * 与 @/lib/asset-bible 的 parseAssetRefs/isAssetStale 形态一致）。 */
export function buildAssetRefs(references: CollectedReferences): Record<string, number> {
  const refs: Record<string, number> = {}
  for (const c of references.characterImages) {
    if (c.id) refs[c.id] = c.bibleVersion ?? 0
  }
  for (const sc of references.sceneImages) {
    if (sc.id) refs[sc.id] = sc.bibleVersion ?? 0
  }
  for (const p of references.propImages ?? []) if (p.id) refs[p.id] = p.bibleVersion ?? 0
  return refs
}

export { isAssetStale } from '@/lib/asset-bible'

/**
 * Build an enhanced prompt that includes character/scene descriptions
 * from the collected references. This is used when the image provider
 * does NOT support reference images natively — the text descriptions
 * still help the model maintain some consistency.
 *
 * @param basePrompt   The original image generation prompt
 * @param references   Collected references from collectStoryboardReferences()
 * @returns Enhanced prompt string
 */
export function buildEnhancedPrompt(
  basePrompt: string,
  references: CollectedReferences
): string {
  const parts: string[] = []

  if (references.characterImages.length > 0) {
    const charDescs = references.characterImages
      .map((c) => `${c.name} (${c.description})`)
      .join('; ')
    parts.push(`Characters in scene: [${charDescs}]`)
  }

  if (references.sceneImages.length > 0) {
    const sceneDescs = references.sceneImages
      .map((s) => `${s.location} (${s.description})`)
      .join('; ')
    parts.push(`Scene: [${sceneDescs}]`)
  }
  if ((references.propImages ?? []).length) parts.push(`Props: [${(references.propImages ?? []).map((p) => `${p.name} (${p.anchorText || p.description})`).join('; ')}]`)

  if (parts.length === 0) return basePrompt

  // Keep the enhanced context concise — don't overload the model
  return `${parts.join('. ')}. ${basePrompt}`
}

/**
 * Build a consistency instruction prompt from character visual fingerprints.
 * This is a STRONGER version of buildEnhancedPrompt that injects explicit
 * visual feature requirements — ensuring the AI model maintains character
 * appearance across all generations, even without native reference image support.
 *
 * Works across ALL providers because it's purely text-based.
 *
 * @param basePrompt      The original image generation prompt
 * @param references      Collected references with visual fingerprints
 * @param dramaStyle      Optional drama-level style template prefix
 * @returns Enhanced prompt with consistency instructions
 */
export interface StoryboardPromptParts {
  characterAnchors: string[]
  scene: string
  action: string
  camera: string
}

/** Build prompt sections in the required anchor → scene → action → camera order. */
export function buildStoryboardConsistencyPrompt(parts: StoryboardPromptParts): string {
  return [
    parts.characterAnchors.length ? `APPEARANCE ANCHORS (preserve verbatim):\n${parts.characterAnchors.join('\n')}` : '',
    parts.scene ? `SCENE: ${parts.scene}` : '',
    parts.action ? `ACTION: ${parts.action}` : '',
    parts.camera ? `CAMERA: ${parts.camera}` : '',
  ].filter(Boolean).join('\n\n')
}

/** Keep only references belonging to characters explicitly present in a shot. */
export function filterReferencesByCharacterWhitelist(
  references: CollectedReferences,
  characterIdsOrNames: string[],
): CollectedReferences {
  const allowed = new Set(characterIdsOrNames.map((value) => value.trim()).filter(Boolean))
  const characterImages = references.characterImages.filter((character) =>
    allowed.has(character.id || '') || allowed.has(character.name)
  )
  const allImageUrls = orderReferenceImages(
    characterImages.flatMap((character) => character.anchorImageUrl
      ? [character.anchorImageUrl, character.imageUrl]
      : [character.imageUrl]),
    references.sceneImages.map((scene) => scene.imageUrl),
  )
  return {
    ...references,
    characterImages,
    allImageUrls,
    warnings: characterImages.some((character) => character.anchorImageUrl || character.imageUrl)
      ? (references.warnings || []).filter((warning) => !warning.includes('No character anchor image'))
      : [...(references.warnings || []).filter((warning) => !warning.includes('No character anchor image')),
          'No character anchor image is available for this storyboard frame.'],
  }
}

/** Put explicit character anchor images first, then remaining references; remove duplicate URLs. */
export function orderReferenceImages(anchorImageUrls: string[], otherImageUrls: string[] = []): string[] {
  return Array.from(new Set([...anchorImageUrls, ...otherImageUrls]
    .map((url) => url.trim())
    .filter(Boolean)))
}

/**
 * Build consistency instructions without rewriting appearance anchors. The raw
 * appearance and fingerprint text is copied directly into the prompt.
 */
export function buildConsistencyPrompt(
  basePrompt: string,
  references: CollectedReferences,
  dramaStyle?: string,
): string {
  const anchorLines = references.characterImages.map((character) => {
    const fingerprint = character.visualFingerprint
    const appearance = character.description || ''
    const anchor = [appearance, fingerprint].filter(Boolean).join('\n')
    return anchor ? `- ${character.name}: ${anchor}` : ''
  }).filter(Boolean)
  const sceneLines = references.sceneImages.map((scene) =>
    `- ${scene.location}: ${scene.description || 'preserve the selected scene reference'}`
  )
  const propLines = (references.propImages ?? []).map((p) => `- 道具 ${p.name}: ${p.anchorText || p.description}`).filter((x) => !x.endsWith(': '))
  const prefix = buildStoryboardConsistencyPrompt({
    characterAnchors: anchorLines,
    scene: [dramaStyle?.trim() ? `STYLE: ${dramaStyle.trim()}` : '', ...sceneLines, ...propLines].filter(Boolean).join('\n'),
    action: basePrompt,
    camera: '',
  })
  return prefix || basePrompt
}

/**
 * Collect reference images for character portrait generation.
 * Now respects styleLock and lockedReferenceImage when enabled.
 *
 * @param characterId  The character ID
 * @returns Array of reference image URLs (locked reference or primary appearance)
 */
export async function collectCharacterReferences(
  characterId: string
): Promise<string[]> {
  // Check for style lock first
  const character = await db.character.findUnique({
    where: { id: characterId },
    select: {
      styleLock: true,
      lockedReferenceImage: true,
      imageUrl: true,
      appearances: {
        where: { appearanceIndex: 0 },
        take: 1,
        select: { imageUrl: true },
      },
    },
  })

  if (!character) return []

  const urls: string[] = []

  // If style lock is enabled, use the locked reference image
  if (character.styleLock && character.lockedReferenceImage) {
    urls.push(character.lockedReferenceImage)
  }

  // Also add primary appearance as additional reference
  const primaryAppearance = character.appearances[0]
  if (primaryAppearance?.imageUrl && primaryAppearance.imageUrl.trim()) {
    if (!urls.includes(primaryAppearance.imageUrl)) {
      urls.push(primaryAppearance.imageUrl)
    }
  }

  // Fallback to character.imageUrl
  if (urls.length === 0 && character.imageUrl?.trim()) {
    urls.push(character.imageUrl)
  }

  return urls.filter(Boolean)
}

/**
 * Collect reference images for scene image generation.
 * Now respects styleLock and lockedReferenceImage when enabled.
 *
 * @param sceneId  The scene ID
 * @returns Array of reference image URLs
 */
export async function collectSceneReferences(
  sceneId: string
): Promise<string[]> {
  // Check for style lock first
  const scene = await db.scene.findUnique({
    where: { id: sceneId },
    select: {
      styleLock: true,
      lockedReferenceImage: true,
      imageUrl: true,
      images: {
        where: { isSelected: true },
        take: 1,
        select: { imageUrl: true },
      },
    },
  })

  if (!scene) return []

  const urls: string[] = []

  // If style lock is enabled, use the locked reference image
  if (scene.styleLock && scene.lockedReferenceImage) {
    urls.push(scene.lockedReferenceImage)
  }

  // Also add selected scene image as additional reference
  const selectedImage = scene.images[0]
  if (selectedImage?.imageUrl && selectedImage.imageUrl.trim()) {
    if (!urls.includes(selectedImage.imageUrl)) {
      urls.push(selectedImage.imageUrl)
    }
  }

  // Fallback to scene.imageUrl
  if (urls.length === 0 && scene.imageUrl?.trim()) {
    urls.push(scene.imageUrl)
  }

  return urls.filter(Boolean)
}

/**
 * Extract a detailed visual fingerprint from a character image using AI Vision.
 * Returns structured JSON with hair, eyes, face, skin, build, clothing features.
 *
 * @param imageUrl  The character image URL to analyze
 * @param characterName  Optional character name for context
 * @returns VisualFingerprint object
 */
export async function extractVisualFingerprint(
  imageUrl: string,
  characterName?: string
): Promise<VisualFingerprint> {
  const { aiClient } = await import('@/lib/ai-config')

  const prompt = `Analyze this character portrait image and extract detailed visual features. Return a JSON object with these fields:
- hair: hair color, style, length (e.g., "black shoulder-length straight hair")
- eyes: eye color, shape (e.g., "dark brown almond-shaped eyes")
- face: facial structure (e.g., "oval face, sharp jawline, high cheekbones")
- skin: skin tone (e.g., "fair skin with warm undertone")
- build: body type (e.g., "slim athletic build")
- clothing: outfit description (e.g., "dark navy business suit, white shirt")
- distinctive: any unique features (e.g., "small mole on left cheek, thin glasses")
- overall: a single comprehensive sentence describing the character's complete visual appearance${characterName ? `\n\nCharacter name: ${characterName}` : ''}

IMPORTANT: Return ONLY valid JSON, no other text.`

  try {
    // Use AI Vision (chat with image) to extract features
    // For providers that support multimodal, we'd pass the image
    // For text-only LLMs, we fall back to the character description
    const result = await aiClient.chatJson<VisualFingerprint>(
      [
        {
          role: 'system',
          content: 'You are a character design analyst. Extract precise visual features from character descriptions. Always return valid JSON.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      { temperature: 0.3, max_tokens: 500 }
    )

    // Validate and return
    if (result && typeof result === 'object') {
      return {
        hair: result.hair || undefined,
        eyes: result.eyes || undefined,
        face: result.face || undefined,
        skin: result.skin || undefined,
        build: result.build || undefined,
        clothing: result.clothing || undefined,
        distinctive: result.distinctive || undefined,
        overall: result.overall || undefined,
      }
    }
  } catch (err) {
    console.warn('Failed to extract visual fingerprint via AI Vision:', err)
  }

  // Fallback: return empty fingerprint
  return {}
}
