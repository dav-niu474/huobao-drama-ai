import { db } from '@/lib/db'
import { ToolExecutor } from './shared'
import { VoiceEntry, getActiveProviderVoices, VOICE_CATALOG } from '@/lib/voice-catalog'

export const getCharacters: ToolExecutor = async (_params, context) => {
  const characters = await db.character.findMany({
    where: { dramaId: context.dramaId },
    orderBy: { createdAt: 'asc' },
  })
  return characters.map((c) => ({
    id: c.id,
    name: c.name,
    role: c.role,
    gender: c.gender,
    personality: c.personality,
    voiceStyle: c.voiceStyle,
    voiceId: c.voiceId,
    hasVoice: !!c.voiceId,
  }))
}

export const listAvailableVoices: ToolExecutor = async (params) => {
  const gender = (params.gender as string) || 'all'
  const voices = await getActiveProviderVoices()
  const filtered =
    gender === 'all'
      ? voices
      : voices.filter((v) => v.gender === gender)
  return filtered
}

export const assignVoice: ToolExecutor = async (params, context) => {
  const characterName = params.characterName as string
  const voiceId = params.voiceId as string

  if (!characterName || !voiceId) {
    throw new Error('characterName and voiceId are required')
  }

  const character = await db.character.findFirst({
    where: {
      dramaId: context.dramaId,
      name: { equals: characterName },
    },
  })

  if (!character) {
    throw new Error(`Character "${characterName}" not found in this drama`)
  }

  // Validate voiceId against active provider's catalog
  const voices = await getActiveProviderVoices()
  const voiceExists = voices.some((v) => v.id === voiceId)
  if (!voiceExists) {
    throw new Error(
      `Voice "${voiceId}" not found. Available: ${voices.map((v) => v.id).join(', ')}`
    )
  }

  await db.character.update({
    where: { id: character.id },
    data: { voiceId },
  })

  const voiceInfo = voices.find((v) => v.id === voiceId)!
  return {
    success: true,
    character: character.name,
    voiceId,
    voiceName: voiceInfo.name,
    message: `已为角色"${character.name}"分配音色"${voiceInfo.name}"`,
  }
}

