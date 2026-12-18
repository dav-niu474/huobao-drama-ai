// ============================================================
// Agent Architecture — Default System Prompts
// Prompt definitions live in ./prompts, grouped by responsibility.
// ============================================================

import { AgentType } from './types'
import { ScriptParserPrompt, ExtractorPrompt, EventExtractorPrompt, AssetExtractorPrompt } from './prompts/script-analysis-prompts'
import { ScriptRewriterPrompt, ScriptGeneratorPrompt } from './prompts/script-writing-prompts'
import { StoryboardBreakerPrompt, StoryboardTableGeneratorPrompt } from './prompts/storyboard-prompts'
import { StorySkeletonPrompt, AdaptationStrategyPrompt } from './prompts/adaptation-prompts'
import { GridPromptGeneratorPrompt } from './prompts/visual-prompts'
import { VoiceAssignerPrompt } from './prompts/voice-prompts'

export const DEFAULT_SYSTEM_PROMPTS: Record<AgentType, string> = {
  script_parser: ScriptParserPrompt,
  script_rewriter: ScriptRewriterPrompt,
  extractor: ExtractorPrompt,
  storyboard_breaker: StoryboardBreakerPrompt,
  voice_assigner: VoiceAssignerPrompt,
  grid_prompt_generator: GridPromptGeneratorPrompt,
  story_skeleton: StorySkeletonPrompt,
  adaptation_strategy: AdaptationStrategyPrompt,
  script_generator: ScriptGeneratorPrompt,
  event_extractor: EventExtractorPrompt,
  asset_extractor: AssetExtractorPrompt,
  storyboard_table_generator: StoryboardTableGeneratorPrompt,
}
