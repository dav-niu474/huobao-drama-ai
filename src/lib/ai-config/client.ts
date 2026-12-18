/** Compatibility entry point for the split AI client modules. */
export { AsyncTaskError, userIdContext, generationContext, fetchReferenceImagesAsBase64 } from './shared'
export * from './retry'
export { parseJsonFromLlmResponse } from './json'
export { AI_SYSTEM_PROMPTS } from './prompts'
import { chatMethods } from './chat'
import { imageMethods } from './image'
import { videoMethods } from './video'
import { ttsMethods } from './tts'
import { connectionMethods } from './connection'

export const aiClient = {
  ...chatMethods,
  ...imageMethods,
  ...videoMethods,
  ...ttsMethods,
  ...connectionMethods,
}
