import { z } from 'zod'
import type { AgentDefinition, AgentTool } from '../engine'

const shotTypes = [
  'extreme-wide', 'wide', 'medium', 'close-up', 'extreme-close-up',
  'over-shoulder', 'pov', 'two-shot',
] as const
const cameraAngles = ['eye-level', 'low-angle', 'high-angle', 'dutch-angle', 'birds-eye', 'worms-eye'] as const
const cameraMovements = [
  'static', 'pan-left', 'pan-right', 'tilt-up', 'tilt-down', 'zoom-in', 'zoom-out',
  'dolly-in', 'dolly-out', 'tracking', 'crane-up', 'crane-down', 'handheld', 'steady',
] as const

const dialogueSchema = z.object({
  character: z.string().min(1),
  text: z.string().min(1),
  parenthetical: z.string().optional(),
})

const sceneSchema = z.object({
  sceneNumber: z.number().int().positive(),
  heading: z.string().min(1),
  purpose: z.string().min(1),
  description: z.string().min(1),
  action: z.string().min(1),
  dialogue: z.array(dialogueSchema),
  transition: z.string().optional(),
})

export const screenwriterOutputSchema = z.object({
  title: z.string().min(1),
  logline: z.string().min(1),
  scenes: z.array(sceneSchema).min(1),
  continuityNotes: z.array(z.string()).default([]),
})

const shotSchema = z.object({
  shotNumber: z.number().int().positive(),
  sceneNumber: z.number().int().positive().optional(),
  title: z.string().min(1),
  shotType: z.enum(shotTypes),
  cameraAngle: z.enum(cameraAngles),
  cameraMovement: z.enum(cameraMovements),
  action: z.string().min(1),
  dialogue: z.string().nullable(),
  dialogueChar: z.string().nullable(),
  duration: z.number().positive().max(120),
  imagePrompt: z.string().min(1),
  videoPrompt: z.string().min(1),
  atmosphere: z.string().min(1),
  characters: z.array(z.string().min(1)).default([]),
})

export const directorOutputSchema = z.object({
  shots: z.array(shotSchema).min(1),
  totalDuration: z.number().nonnegative().optional(),
  continuityNotes: z.array(z.string()).default([]),
})

const visualAnchorSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
  prompt: z.string().min(1),
  referenceViews: z.array(z.enum(['front', 'side', 'back', 'full-body', 'expression'])).min(1),
  locked: z.boolean(),
})

export const artOutputSchema = z.object({
  styleBible: z.object({
    visualStyle: z.string().min(1),
    colorPalette: z.string().min(1),
    lighting: z.string().min(1),
    negativePrompt: z.string().optional(),
  }),
  characters: z.array(visualAnchorSchema),
  scenes: z.array(visualAnchorSchema),
  props: z.array(visualAnchorSchema),
})

const voiceAssignmentSchema = z.object({
  character: z.string().min(1),
  voiceId: z.string().min(1),
  voiceName: z.string().min(1),
  rationale: z.string().min(1),
  delivery: z.object({
    pace: z.enum(['slow', 'measured', 'normal', 'brisk', 'fast']),
    tone: z.string().min(1),
    emotion: z.string().min(1),
  }),
})

export const voiceOutputSchema = z.object({
  assignments: z.array(voiceAssignmentSchema),
  warnings: z.array(z.string()).default([]),
})

const reviewIssueSchema = z.object({
  severity: z.enum(['critical', 'major', 'minor', 'info']),
  category: z.enum(['story', 'continuity', 'visual', 'audio', 'safety', 'format']),
  location: z.string().min(1),
  message: z.string().min(1),
  recommendation: z.string().min(1),
})

export const reviewerOutputSchema = z.object({
  status: z.enum(['pass', 'revise', 'reject']),
  passed: z.boolean(),
  score: z.number().int().min(0).max(100),
  summary: z.string().min(1),
  issues: z.array(reviewIssueSchema),
})

// Aliases keep the contracts discoverable under both the crew role and the output name.
export const writerOutputSchema = screenwriterOutputSchema
export const storyboardOutputSchema = directorOutputSchema
export const reviewOutputSchema = reviewerOutputSchema

function tool(name: string, description: string): AgentTool {
  return { name, description }
}

const tools = {
  readScript: tool('read_script', '读取当前剧本和分集上下文。'),
  readProjectState: tool('read_project_state', '读取项目配置、风格 DNA 与生产状态。'),
  readAssets: tool('read_assets', '读取角色、场景、道具及其视觉锚点。'),
  readCharacters: tool('read_characters', '读取角色档案与已锁定的声音设定。'),
  readStoryboard: tool('read_storyboard', '读取已有分镜、镜头状态和版本。'),
  saveScript: tool('save_script', '保存结构化剧本草稿或修订稿。'),
  saveStoryboards: tool('save_storyboards', '按批次保存分镜和镜头提示词。'),
  generateImage: tool('generate_image', '根据美术提示词生成角色、场景或道具图。'),
  saveArtAssets: tool('save_art_assets', '保存视觉锚点、风格设定和变体引用。'),
  listVoices: tool('list_available_voices', '列出可用的 TTS 音色及其能力描述。'),
  assignVoice: tool('assign_voice', '为角色保存音色分配和演绎参数。'),
  generateAudio: tool('generate_audio', '根据已分配音色生成试听或配音片段。'),
  runConsistencyCheck: tool('run_consistency_check', '执行跨角色、场景、镜头和声音的一致性检查。'),
  scoreOutput: tool('score_output', '按审核维度对产物评分并返回证据。'),
  estimateCost: tool('estimate_cost', '估算本次生成所需的调用量与成本。'),
} as const

export type CrewAgentId = 'writer' | 'director' | 'artist' | 'voice' | 'reviewer'
export type CrewAgent = AgentDefinition & {
  id: CrewAgentId
  toolWhitelist: readonly string[]
}

type TypedCrewAgent<T> = AgentDefinition<T> & {
  id: CrewAgentId
  toolWhitelist: readonly string[]
}

function defineAgent<T>(
  definition: Omit<TypedCrewAgent<T>, 'toolWhitelist'>,
): TypedCrewAgent<T> {
  const toolWhitelist = (definition.tools ?? []).map(({ name }) => name)
  return { ...definition, toolWhitelist }
}

export const screenwriterAgent = defineAgent<z.infer<typeof screenwriterOutputSchema>>({
  id: 'writer',
  role: '编剧：负责把故事和素材写成可拍摄的短剧剧本',
  instructions: '你是专业短剧编剧。读取原始故事、项目配置和已有资产，围绕单一主线写出可拍摄的场景、动作与对白。场景必须有明确目的，动作必须可视化；对白简洁口语化，保留关键潜台词。遵循 3-15-45 节奏、每集情绪爆点和集末钩子，不能凭空改变角色动机或世界观。输出严格符合 Zod 契约的 JSON，不输出 Markdown 或解释。',
  skills: ['consistency'],
  tools: [tools.readScript, tools.readProjectState, tools.readAssets, tools.saveScript],
  outputSchema: screenwriterOutputSchema,
})

export const writerAgent = screenwriterAgent

export const directorAgent = defineAgent<z.infer<typeof directorOutputSchema>>({
  id: 'director',
  role: '导演（分镜）：负责把剧本转成连续可执行的镜头',
  instructions: '你是资深导演和分镜师。先读取剧本、角色锚点和场景状态，再把每个叙事动作拆成连续镜头。使用镜头语言技能选择景别、角度、构图和运镜；对白镜头保证口型与时长匹配，动作和视线在镜头间连续。每个镜头生成英文 imagePrompt 与分段 XML videoPrompt，分批保存 3-5 个镜头。输出严格符合 Zod 契约的 JSON。',
  skills: ['shot-language', 'consistency'],
  tools: [tools.readScript, tools.readAssets, tools.readStoryboard, tools.saveStoryboards, tools.estimateCost],
  outputSchema: directorOutputSchema,
})

export const artistAgent = defineAgent<z.infer<typeof artOutputSchema>>({
  id: 'artist',
  role: '美术：负责风格设定、角色锚点和场景变体',
  instructions: '你是影视美术指导与提示词工程师。建立项目风格圣经，为角色、场景和关键道具生成可复用的视觉锚点与变体。角色外貌、服装、发型和色彩必须稳定；英文提示词按固定顺序写清风格、主体、空间、光线、构图和画质。只引用项目已有设定，发现缺少锚点时明确标记，不用新的描述悄悄替换旧设定。输出严格符合 Zod 契约的 JSON。',
  skills: ['consistency'],
  tools: [tools.readProjectState, tools.readAssets, tools.generateImage, tools.saveArtAssets, tools.estimateCost],
  outputSchema: artOutputSchema,
})

export const voiceAgent = defineAgent<z.infer<typeof voiceOutputSchema>>({
  id: 'voice',
  role: '配音：负责角色音色选择、演绎参数和试听',
  instructions: '你是影视配音指导。读取角色年龄、性别、性格、戏份和已有音色，先列出可用音色，再为每个角色分配可辨识且不冲突的声音。主角和反派要有明确差异；语速、音高、音色和情绪要服务于角色弧线，并与对白时长匹配。未经工具确认不得虚构 voiceId。输出严格符合 Zod 契约的 JSON。',
  skills: ['consistency'],
  tools: [tools.readCharacters, tools.listVoices, tools.assignVoice, tools.generateAudio],
  outputSchema: voiceOutputSchema,
})

export const reviewerAgent = defineAgent<z.infer<typeof reviewerOutputSchema>>({
  id: 'reviewer',
  role: '审核：负责故事、画面、声音、安全与跨阶段一致性质量门',
  instructions: '你是制作质量审核员。必须先通过工具读取待审产物和项目状态，逐项检查故事逻辑、镜头可拍性、角色与场景一致性、声音匹配、提示词格式、安全红线和输出契约。对每个问题给出严重程度、具体位置、证据和可执行建议；只报告问题和建议，不直接修改产物。依据一致性六件套检查锚点、白名单、提示词顺序、固定种子和参考图传递。输出严格符合 Zod 契约的 JSON。',
  skills: ['shot-language', 'consistency'],
  tools: [tools.readProjectState, tools.readAssets, tools.readStoryboard, tools.runConsistencyCheck, tools.scoreOutput],
  outputSchema: reviewerOutputSchema,
})

export const CREW = [
  screenwriterAgent,
  directorAgent,
  artistAgent,
  voiceAgent,
  reviewerAgent,
] as const

export const CREW_BY_ID: Readonly<Record<CrewAgentId, CrewAgent>> = Object.fromEntries(
  CREW.map(agent => [agent.id, agent]),
) as Record<CrewAgentId, CrewAgent>

const aliases: Record<string, CrewAgentId> = {
  screenwriter: 'writer',
  'screen-writer': 'writer',
  'art-director': 'artist',
  art: 'artist',
  'voice-director': 'voice',
  auditor: 'reviewer',
  review: 'reviewer',
}

export function findAgentById(id: string): CrewAgent | undefined {
  const canonicalId = (aliases[id] ?? id) as CrewAgentId
  return CREW_BY_ID[canonicalId]
}

export const getAgentById = findAgentById
export const findCrewAgent = findAgentById
export const artAgent = artistAgent
export const reviewAgent = reviewerAgent
