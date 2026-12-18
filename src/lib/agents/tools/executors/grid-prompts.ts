import { db } from '@/lib/db'
import { ToolExecutor } from './shared'

// ============================================================

export const readCharacters: ToolExecutor = async (_params, context) => {
  const characters = await db.character.findMany({
    where: { dramaId: context.dramaId },
    orderBy: { createdAt: 'asc' },
  })
  return characters.map((c) => ({
    id: c.id,
    name: c.name,
    gender: c.gender,
    age: c.age,
    appearance: c.appearance,
    personality: c.personality,
    voiceStyle: c.voiceStyle,
  }))
}

export const readScenes: ToolExecutor = async (_params, context) => {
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

export const readShots: ToolExecutor = async (_params, context) => {
  const storyboards = await db.storyboard.findMany({
    where: { episodeId: context.episodeId },
    orderBy: { shotNumber: 'asc' },
  })
  return storyboards.map((sb) => ({
    id: sb.id,
    shotNumber: sb.shotNumber,
    title: sb.title,
    shotType: sb.shotType,
    cameraAngle: sb.cameraAngle,
    cameraMovement: sb.cameraMovement,
    action: sb.action,
    dialogue: sb.dialogue,
    dialogueChar: sb.dialogueChar,
    duration: sb.duration,
    imagePrompt: sb.imagePrompt,
    videoPrompt: sb.videoPrompt,
    atmosphere: sb.atmosphere,
  }))
}

export const generateCharacterPrompt: ToolExecutor = async (params, context) => {
  const characterName = params.characterName as string
  const prompt = params.prompt as string

  if (!characterName || !prompt) {
    throw new Error('characterName and prompt are required')
  }

  // Find the character and save the prompt to imagePrompt field
  const character = await db.character.findFirst({
    where: {
      dramaId: context.dramaId,
      name: { equals: characterName },
    },
  })

  if (!character) {
    throw new Error(`Character "${characterName}" not found`)
  }

  // Save the generated prompt to the Character's imagePrompt field
  await db.character.update({
    where: { id: character.id },
    data: { imagePrompt: prompt },
  })

  return {
    success: true,
    characterName,
    prompt,
    message: `角色"${characterName}"的肖像提示词已生成并保存`,
  }
}

export const generateScenePrompt: ToolExecutor = async (params, context) => {
  const sceneLocation = params.sceneLocation as string
  const prompt = params.prompt as string

  if (!sceneLocation || !prompt) {
    throw new Error('sceneLocation and prompt are required')
  }

  // Find the scene and update its prompt field
  const scene = await db.scene.findFirst({
    where: {
      dramaId: context.dramaId,
      location: { equals: sceneLocation },
    },
  })

  if (!scene) {
    throw new Error(`Scene "${sceneLocation}" not found`)
  }

  await db.scene.update({
    where: { id: scene.id },
    data: { prompt },
  })

  return {
    success: true,
    sceneLocation,
    prompt,
    message: `场景"${sceneLocation}"的背景提示词已生成并保存`,
  }
}

export const generateGridPrompt: ToolExecutor = async (params, context) => {
  const shotNumber = params.shotNumber as number
  const imagePrompt = params.imagePrompt as string
  const videoPrompt = params.videoPrompt as string

  if (!shotNumber || !imagePrompt) {
    throw new Error('shotNumber and imagePrompt are required')
  }

  const storyboard = await db.storyboard.findFirst({
    where: {
      episodeId: context.episodeId,
      shotNumber,
    },
  })

  if (!storyboard) {
    throw new Error(`Storyboard shot ${shotNumber} not found`)
  }

  const updateData: Record<string, string> = { imagePrompt }
  if (videoPrompt) {
    updateData.videoPrompt = videoPrompt
  }

  await db.storyboard.update({
    where: { id: storyboard.id },
    data: updateData,
  })

  return {
    success: true,
    shotNumber,
    imagePrompt,
    videoPrompt: videoPrompt || null,
    message: `镜头 ${shotNumber} 的宫格提示词已生成并保存`,
  }
}
