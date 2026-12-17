import { db } from '@/lib/db'
import { ToolExecutor } from './shared'

// ============================================================

export const readScriptForExtraction: ToolExecutor = async (_params, context) => {
  const episode = await db.episode.findUnique({
    where: { id: context.episodeId },
    select: {
      scriptContent: true,
      rawContent: true,
    },
  })
  if (!episode) {
    throw new Error(`Episode ${context.episodeId} not found`)
  }
  return {
    scriptContent: episode.scriptContent || episode.rawContent || '',
  }
}

export const readExistingCharacters: ToolExecutor = async (_params, context) => {
  const characters = await db.character.findMany({
    where: { dramaId: context.dramaId },
    orderBy: { createdAt: 'asc' },
  })
  return characters.map((c) => ({
    id: c.id,
    name: c.name,
    role: c.role,
    gender: c.gender,
    age: c.age,
    appearance: c.appearance,
    personality: c.personality,
    voiceStyle: c.voiceStyle,
    voiceId: c.voiceId,
  }))
}

export const readExistingScenes: ToolExecutor = async (_params, context) => {
  const scenes = await db.scene.findMany({
    where: { dramaId: context.dramaId },
    orderBy: { createdAt: 'asc' },
  })
  return scenes.map((s) => ({
    id: s.id,
    location: s.location,
    timeOfDay: s.timeOfDay,
    description: s.description,
    prompt: s.prompt,
  }))
}

export const saveCharacters: ToolExecutor = async (params, context) => {
  const characters = params.characters as Array<{
    name: string
    role?: string
    gender?: string
    age?: string
    appearance?: string
    personality?: string
    voiceStyle?: string
    imagePrompt?: string
  }>

  if (!Array.isArray(characters)) {
    throw new Error('characters must be an array')
  }

  // Get existing characters for dedup
  const existing = await db.character.findMany({
    where: { dramaId: context.dramaId },
  })

  const results: Array<{ name: string; action: string }> = []

  for (const char of characters) {
    // Check for existing character with same name
    const existingChar = existing.find(
      (e) => e.name.toLowerCase() === char.name.toLowerCase()
    )

    if (existingChar) {
      // Merge: update empty fields with new data
      const updateData: Record<string, string> = {}
      if (!existingChar.role && char.role) updateData.role = char.role
      if (!existingChar.gender && char.gender) updateData.gender = char.gender
      if (!existingChar.age && char.age) updateData.age = char.age
      if (!existingChar.appearance && char.appearance)
        updateData.appearance = char.appearance
      if (!existingChar.personality && char.personality)
        updateData.personality = char.personality
      if (!existingChar.voiceStyle && char.voiceStyle)
        updateData.voiceStyle = char.voiceStyle
      if (!existingChar.imagePrompt && char.imagePrompt)
        updateData.imagePrompt = char.imagePrompt

      if (Object.keys(updateData).length > 0) {
        await db.character.update({
          where: { id: existingChar.id },
          data: updateData,
        })
        results.push({ name: char.name, action: 'merged' })
      } else {
        results.push({ name: char.name, action: 'no_change' })
      }
    } else {
      // Create new character
      await db.character.create({
        data: {
          dramaId: context.dramaId,
          name: char.name,
          role: char.role || 'supporting',
          gender: char.gender || 'unknown',
          age: char.age || '',
          appearance: char.appearance || '',
          personality: char.personality || '',
          voiceStyle: char.voiceStyle || '',
          imagePrompt: char.imagePrompt || '',
        },
      })
      results.push({ name: char.name, action: 'created' })
    }
  }

  return { success: true, results }
}

export const saveScenes: ToolExecutor = async (params, context) => {
  const scenes = params.scenes as Array<{
    location: string
    timeOfDay?: string
    description?: string
    prompt?: string
  }>

  if (!Array.isArray(scenes)) {
    throw new Error('scenes must be an array')
  }

  // Get existing scenes for dedup
  const existing = await db.scene.findMany({
    where: { dramaId: context.dramaId },
  })

  const results: Array<{ location: string; action: string }> = []

  for (const scene of scenes) {
    // Check for existing scene with same location and timeOfDay
    const existingScene = existing.find(
      (e) =>
        e.location.toLowerCase() === scene.location.toLowerCase() &&
        e.timeOfDay === (scene.timeOfDay || 'day')
    )

    if (existingScene) {
      // Merge: update with richer description if available
      const updateData: Record<string, string> = {}
      if (
        scene.description &&
        scene.description.length > existingScene.description.length
      ) {
        updateData.description = scene.description
      }
      if (scene.prompt && !existingScene.prompt) {
        updateData.prompt = scene.prompt
      }
      if (
        scene.prompt &&
        existingScene.prompt &&
        scene.prompt.length > existingScene.prompt.length
      ) {
        updateData.prompt = scene.prompt
      }

      if (Object.keys(updateData).length > 0) {
        await db.scene.update({
          where: { id: existingScene.id },
          data: updateData,
        })
        results.push({ location: scene.location, action: 'merged' })
      } else {
        results.push({ location: scene.location, action: 'no_change' })
      }
    } else {
      // Create new scene
      await db.scene.create({
        data: {
          dramaId: context.dramaId,
          location: scene.location,
          timeOfDay: scene.timeOfDay || 'day',
          description: scene.description || '',
          prompt: scene.prompt || '',
        },
      })
      results.push({ location: scene.location, action: 'created' })
    }
  }

  return { success: true, results }
}

// ============================================================
// Prop Tools
// ============================================================

export const readExistingProps: ToolExecutor = async (_params, context) => {
  const props = await db.prop.findMany({
    where: { dramaId: context.dramaId },
    orderBy: { createdAt: 'asc' },
  })
  return props.map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category,
    description: p.description,
    imagePrompt: p.imagePrompt,
  }))
}

export const saveProps: ToolExecutor = async (params, context) => {
  const props = params.props as Array<{
    name: string
    category?: string
    description?: string
    imagePrompt?: string
  }>

  if (!Array.isArray(props)) {
    throw new Error('props must be an array')
  }

  // Get existing props for dedup
  const existing = await db.prop.findMany({
    where: { dramaId: context.dramaId },
  })

  const results: Array<{ name: string; action: string }> = []

  for (const prop of props) {
    // Check for existing prop with same name (case-insensitive)
    const existingProp = existing.find(
      (e) => e.name.toLowerCase() === prop.name.toLowerCase()
    )

    if (existingProp) {
      // Merge: update empty fields with new data
      const updateData: Record<string, string> = {}
      if (!existingProp.category && prop.category) updateData.category = prop.category
      if (!existingProp.description && prop.description) updateData.description = prop.description
      if (!existingProp.imagePrompt && prop.imagePrompt) updateData.imagePrompt = prop.imagePrompt
      // Also update if new description is richer
      if (prop.description && prop.description.length > existingProp.description.length) {
        updateData.description = prop.description
      }

      if (Object.keys(updateData).length > 0) {
        await db.prop.update({
          where: { id: existingProp.id },
          data: updateData,
        })
        results.push({ name: prop.name, action: 'merged' })
      } else {
        results.push({ name: prop.name, action: 'no_change' })
      }
    } else {
      // Create new prop
      await db.prop.create({
        data: {
          dramaId: context.dramaId,
          name: prop.name,
          category: prop.category || 'other',
          description: prop.description || '',
          imagePrompt: prop.imagePrompt || null,
        },
      })
      results.push({ name: prop.name, action: 'created' })
    }
  }

  return { success: true, results }
}

