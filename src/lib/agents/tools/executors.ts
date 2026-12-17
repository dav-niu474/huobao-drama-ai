// Agent Architecture — Tool Executors facade.
export * from './executors/shared'

import { ToolExecutor } from './executors/shared'
import { readUploadedText, saveParsedScript } from './executors/script-parser'
import { readEpisodeScript, saveScript } from './executors/script-rewriter'
import { readScriptForExtraction, readExistingCharacters, readExistingScenes, saveCharacters, saveScenes, readExistingProps, saveProps } from './executors/extractor'
import { readStoryboardContext, saveStoryboards, updateStoryboard } from './executors/storyboard'
import { getCharacters, listAvailableVoices, assignVoice } from './executors/voice'
import { readCharacters, readScenes, readShots, generateCharacterPrompt, generateScenePrompt, generateGridPrompt } from './executors/grid-prompts'

// ============================================================
// Executor Registry — Maps tool name to executor function
// ============================================================

export const TOOL_EXECUTORS: Record<string, ToolExecutor> = {
  // Script Parser
  read_uploaded_text: readUploadedText,
  save_parsed_script: saveParsedScript,

  // Script Rewriter
  read_episode_script: readEpisodeScript,
  save_script: saveScript,

  // Extractor
  read_script_for_extraction: readScriptForExtraction,
  read_existing_characters: readExistingCharacters,
  read_existing_scenes: readExistingScenes,
  save_characters: saveCharacters,
  save_scenes: saveScenes,
  read_existing_props: readExistingProps,
  save_props: saveProps,

  // Storyboard Breaker
  read_storyboard_context: readStoryboardContext,
  save_storyboards: saveStoryboards,
  update_storyboard: updateStoryboard,

  // Voice Assigner
  get_characters: getCharacters,
  list_available_voices: listAvailableVoices,
  assign_voice: assignVoice,

  // Grid Prompt Generator
  read_characters: readCharacters,
  read_scenes: readScenes,
  read_shots: readShots,
  generate_character_prompt: generateCharacterPrompt,
  generate_scene_prompt: generateScenePrompt,
  generate_grid_prompt: generateGridPrompt,
}

/**
 * Get executor functions for a given agent type
 */
export function getExecutorsForAgent(
  agentType: string
): Record<string, ToolExecutor> {
  const toolNames = Object.keys(
    AGENT_TOOL_NAMES[agentType as keyof typeof AGENT_TOOL_NAMES] || {}
  )
  const executors: Record<string, ToolExecutor> = {}
  for (const name of toolNames) {
    if (TOOL_EXECUTORS[name]) {
      executors[name] = TOOL_EXECUTORS[name]
    }
  }
  return executors
}

// Map agent type to its tool names
const AGENT_TOOL_NAMES: Record<string, Record<string, string>> = {
  script_parser: {
    read_uploaded_text: 'read_uploaded_text',
    save_parsed_script: 'save_parsed_script',
  },
  script_rewriter: {
    read_episode_script: 'read_episode_script',
    save_script: 'save_script',
  },
  extractor: {
    read_script_for_extraction: 'read_script_for_extraction',
    read_existing_characters: 'read_existing_characters',
    read_existing_scenes: 'read_existing_scenes',
    save_characters: 'save_characters',
    save_scenes: 'save_scenes',
    read_existing_props: 'read_existing_props',
    save_props: 'save_props',
  },
  storyboard_breaker: {
    read_storyboard_context: 'read_storyboard_context',
    save_storyboards: 'save_storyboards',
    update_storyboard: 'update_storyboard',
  },
  voice_assigner: {
    get_characters: 'get_characters',
    list_available_voices: 'list_available_voices',
    assign_voice: 'assign_voice',
  },
  grid_prompt_generator: {
    read_characters: 'read_characters',
    read_scenes: 'read_scenes',
    read_shots: 'read_shots',
    generate_character_prompt: 'generate_character_prompt',
    generate_scene_prompt: 'generate_scene_prompt',
    generate_grid_prompt: 'generate_grid_prompt',
  },
  // 小说→剧本 流水线的三个 agent 不需要工具，只生成文本
  story_skeleton: {},
  adaptation_strategy: {},
  script_generator: {},
  // 事件提取 agent 不需要工具，直接输出 | 分隔的事件行
  event_extractor: {},
}
