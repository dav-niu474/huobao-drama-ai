import { z } from 'zod'

/** The seven domain capabilities exposed to agents. */
export const TOOL_NAMES = [
  'read_script',
  'query_assets',
  'generate_image',
  'generate_video',
  'generate_tts',
  'review_shot',
  'estimate_cost',
] as const

export type ToolName = (typeof TOOL_NAMES)[number]

/** Context supplied by a host application; the tool package never reads it itself. */
export interface ToolHandlerContext {
  signal?: AbortSignal
  requestId?: string
  [key: string]: unknown
}

export type ToolHandler<Input, Output> = (
  input: Input,
  context: ToolHandlerContext,
) => Output | Promise<Output>

const optionalId = z.string().min(1).optional()
const optionalUrl = z.string().url().or(z.string().min(1)).optional()
const looseRecord = z.record(z.string(), z.unknown())

const baseScopeSchema = {
  productionId: optionalId,
  projectId: optionalId,
  episodeId: optionalId,
  episodeNumber: z.number().int().positive().optional(),
}

/** Read the source script and the context selected by the host. */
export const readScriptInputSchema = z.object({
  ...baseScopeSchema,
  sceneNumber: z.number().int().positive().optional(),
  includeContext: z.boolean().optional().default(true),
  includePreviousEpisode: z.boolean().optional().default(false),
}).passthrough()

export const readScriptOutputSchema = z.object({
  ...baseScopeSchema,
  title: z.string().optional(),
  content: z.string().optional(),
  script: z.string().optional(),
  scriptContent: z.string().optional(),
  rawContent: z.string().optional(),
  scenes: z.array(looseRecord).optional(),
  metadata: looseRecord.optional(),
}).passthrough().refine(
  (value) => [value.content, value.script, value.scriptContent, value.rawContent].some((item) => typeof item === 'string'),
  { message: 'read_script output must include content, script, scriptContent, or rawContent' },
)

export const queryAssetsInputSchema = z.object({
  ...baseScopeSchema,
  type: z.enum(['all', 'character', 'scene', 'prop', 'shot', 'image', 'video', 'audio']).optional(),
  assetType: z.enum(['all', 'character', 'scene', 'prop', 'shot', 'image', 'video', 'audio']).optional(),
  query: z.string().optional(),
  ids: z.array(z.string().min(1)).optional(),
  limit: z.number().int().positive().max(200).optional().default(50),
  cursor: z.string().optional(),
  includeVersions: z.boolean().optional().default(false),
}).passthrough()

export const assetSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1).optional(),
  name: z.string().optional(),
  label: z.string().optional(),
  url: optionalUrl,
  thumbnailUrl: optionalUrl,
  prompt: z.string().optional(),
  metadata: looseRecord.optional(),
}).passthrough()

export const queryAssetsOutputSchema = z.object({
  assets: z.array(assetSchema),
  total: z.number().int().nonnegative().optional(),
  nextCursor: z.string().optional(),
}).passthrough()

const generationScopeSchema = {
  ...baseScopeSchema,
  assetId: optionalId,
  shotId: optionalId,
  provider: optionalId,
  model: optionalId,
}

export const generateImageInputSchema = z.object({
  ...generationScopeSchema,
  prompt: z.string().min(1),
  negativePrompt: z.string().optional(),
  size: z.string().regex(/^\d+x\d+$/).optional(),
  aspectRatio: z.string().regex(/^\d+:\d+$/).optional(),
  referenceImages: z.array(optionalUrl.unwrap()).optional(),
  seed: z.number().int().optional(),
  count: z.number().int().positive().max(8).optional().default(1),
  style: z.string().optional(),
}).passthrough()

const mediaGenerationOutputShape = {
  taskId: z.string().min(1).optional(),
  status: z.enum(['queued', 'pending', 'processing', 'completed', 'failed']).optional(),
  url: optionalUrl,
  imageUrl: optionalUrl,
  videoUrl: optionalUrl,
  base64: z.string().min(1).optional(),
  imageBase64: z.string().min(1).optional(),
  error: z.string().optional(),
  provider: z.string().optional(),
  model: z.string().optional(),
  metadata: looseRecord.optional(),
}

export const generateImageOutputSchema = z.object({
  ...mediaGenerationOutputShape,
  width: z.number().positive().optional(),
  height: z.number().positive().optional(),
}).passthrough().refine(
  (value) => [value.taskId, value.url, value.imageUrl, value.base64, value.imageBase64, value.error].some((item) => item !== undefined),
  { message: 'generate_image output must include a task, image, base64 payload, or error' },
)

export const generateVideoInputSchema = z.object({
  ...generationScopeSchema,
  prompt: z.string().min(1),
  firstFrameUrl: optionalUrl,
  lastFrameUrl: optionalUrl,
  referenceImages: z.array(optionalUrl.unwrap()).optional(),
  duration: z.number().positive().max(120).optional(),
  aspectRatio: z.string().regex(/^\d+:\d+$/).optional(),
  seed: z.number().int().optional(),
  generateAudio: z.boolean().optional().default(false),
}).passthrough()

export const generateVideoOutputSchema = z.object({
  ...mediaGenerationOutputShape,
  duration: z.number().nonnegative().optional(),
  audioUrl: optionalUrl,
}).passthrough().refine(
  (value) => [value.taskId, value.url, value.videoUrl, value.error].some((item) => item !== undefined),
  { message: 'generate_video output must include a task, video, or error' },
)

export const generateTtsInputSchema = z.object({
  ...generationScopeSchema,
  text: z.string().min(1),
  voiceId: optionalId,
  voiceStyle: z.string().optional(),
  emotion: z.string().optional(),
  speed: z.number().positive().max(4).optional(),
  format: z.enum(['mp3', 'wav', 'pcm', 'opus']).optional(),
}).passthrough()

export const generateTtsOutputSchema = z.object({
  taskId: z.string().min(1).optional(),
  status: z.enum(['queued', 'pending', 'processing', 'completed', 'failed']).optional(),
  url: optionalUrl,
  audioUrl: optionalUrl,
  audioBase64: z.string().min(1).optional(),
  format: z.string().optional(),
  duration: z.number().nonnegative().optional(),
  error: z.string().optional(),
  provider: z.string().optional(),
  model: z.string().optional(),
  metadata: looseRecord.optional(),
}).passthrough().refine(
  (value) => [value.taskId, value.url, value.audioUrl, value.audioBase64, value.error].some((item) => item !== undefined),
  { message: 'generate_tts output must include a task, audio, base64 payload, or error' },
)

export const reviewShotInputSchema = z.object({
  ...baseScopeSchema,
  shotId: optionalId,
  shot: looseRecord.optional(),
  criteria: z.array(z.string().min(1)).optional(),
  includeMedia: z.boolean().optional().default(true),
}).passthrough().refine(
  (value) => Boolean(value.shotId || value.shot),
  { message: 'review_shot requires shotId or shot' },
)

export const reviewIssueSchema = z.object({
  severity: z.enum(['critical', 'major', 'minor', 'info']).optional(),
  category: z.string().optional(),
  location: z.string().optional(),
  message: z.string().min(1),
  recommendation: z.string().optional(),
}).passthrough()

export const reviewShotOutputSchema = z.object({
  status: z.enum(['pass', 'revise', 'reject']).optional(),
  passed: z.boolean().optional(),
  score: z.number().min(0).max(100).optional(),
  summary: z.string().optional(),
  issues: z.array(reviewIssueSchema).optional().default([]),
  evidence: z.array(z.string()).optional(),
}).passthrough().refine(
  (value) => value.status !== undefined || value.passed !== undefined || value.score !== undefined || value.summary !== undefined || (value.issues?.length ?? 0) > 0,
  { message: 'review_shot output must include a review status, score, summary, or issue' },
)

export const estimateCostOperationSchema = z.object({
  type: z.enum(['text', 'image', 'video', 'tts', 'review', 'other']).optional(),
  quantity: z.number().positive().optional().default(1),
  provider: optionalId,
  model: optionalId,
  duration: z.number().nonnegative().optional(),
  inputTokens: z.number().int().nonnegative().optional(),
  outputTokens: z.number().int().nonnegative().optional(),
  characters: z.number().int().nonnegative().optional(),
  metadata: looseRecord.optional(),
}).passthrough()

export const estimateCostInputSchema = z.object({
  ...baseScopeSchema,
  operations: z.array(estimateCostOperationSchema).min(1).optional(),
  items: z.array(estimateCostOperationSchema).min(1).optional(),
  currency: z.string().length(3).optional().default('USD'),
}).passthrough().refine(
  (value) => Boolean(value.operations?.length || value.items?.length),
  { message: 'estimate_cost requires at least one operation or item' },
)

export const estimateCostLineItemSchema = z.object({
  type: z.string().optional(),
  provider: z.string().optional(),
  model: z.string().optional(),
  quantity: z.number().nonnegative().optional(),
  unitCostUsd: z.number().nonnegative().optional(),
  costUsd: z.number().nonnegative().optional(),
}).passthrough()

export const estimateCostOutputSchema = z.object({
  currency: z.string().length(3).optional().default('USD'),
  totalCostUsd: z.number().nonnegative().optional(),
  estimatedCostUsd: z.number().nonnegative().optional(),
  estimatedCost: z.number().nonnegative().optional(),
  items: z.array(estimateCostLineItemSchema).optional(),
  assumptions: z.array(z.string()).optional(),
  provider: z.string().optional(),
  model: z.string().optional(),
}).passthrough().refine(
  (value) => [value.totalCostUsd, value.estimatedCostUsd, value.estimatedCost].some((item) => typeof item === 'number') || (value.items?.length ?? 0) > 0,
  { message: 'estimate_cost output must include a numeric estimate or line items' },
)

export type ReadScriptInput = z.infer<typeof readScriptInputSchema>
export type ReadScriptOutput = z.infer<typeof readScriptOutputSchema>
export type QueryAssetsInput = z.infer<typeof queryAssetsInputSchema>
export type QueryAssetsOutput = z.infer<typeof queryAssetsOutputSchema>
export type GenerateImageInput = z.infer<typeof generateImageInputSchema>
export type GenerateImageOutput = z.infer<typeof generateImageOutputSchema>
export type GenerateVideoInput = z.infer<typeof generateVideoInputSchema>
export type GenerateVideoOutput = z.infer<typeof generateVideoOutputSchema>
export type GenerateTtsInput = z.infer<typeof generateTtsInputSchema>
export type GenerateTtsOutput = z.infer<typeof generateTtsOutputSchema>
export type ReviewShotInput = z.infer<typeof reviewShotInputSchema>
export type ReviewShotOutput = z.infer<typeof reviewShotOutputSchema>
export type EstimateCostInput = z.infer<typeof estimateCostInputSchema>
export type EstimateCostOutput = z.infer<typeof estimateCostOutputSchema>

export interface ToolContract<Input, Output, Name extends ToolName = ToolName> {
  readonly name: Name
  readonly description: string
  readonly inputSchema: z.ZodType<Input>
  readonly outputSchema: z.ZodType<Output>
}

export interface DomainTool<Input, Output, Name extends ToolName = ToolName> extends ToolContract<Input, Output, Name> {
  readonly handler: ToolHandler<Input, Output>
}

export interface ToolHandlerMap {
  read_script: ToolHandler<ReadScriptInput, ReadScriptOutput>
  query_assets: ToolHandler<QueryAssetsInput, QueryAssetsOutput>
  generate_image: ToolHandler<GenerateImageInput, GenerateImageOutput>
  generate_video: ToolHandler<GenerateVideoInput, GenerateVideoOutput>
  generate_tts: ToolHandler<GenerateTtsInput, GenerateTtsOutput>
  review_shot: ToolHandler<ReviewShotInput, ReviewShotOutput>
  estimate_cost: ToolHandler<EstimateCostInput, EstimateCostOutput>
}

/** Alias used by hosts that call their injected implementations "handlers". */
export type ToolHandlers = ToolHandlerMap
export type PartialToolHandlers = Partial<ToolHandlerMap>

export const toolContracts = {
  read_script: {
    name: 'read_script',
    description: '读取剧本、分集内容和宿主提供的上下文。',
    inputSchema: readScriptInputSchema,
    outputSchema: readScriptOutputSchema,
  },
  query_assets: {
    name: 'query_assets',
    description: '按类型、关键词或 ID 查询角色、场景、道具和镜头资产。',
    inputSchema: queryAssetsInputSchema,
    outputSchema: queryAssetsOutputSchema,
  },
  generate_image: {
    name: 'generate_image',
    description: '根据提示词和可选参考图生成图片。',
    inputSchema: generateImageInputSchema,
    outputSchema: generateImageOutputSchema,
  },
  generate_video: {
    name: 'generate_video',
    description: '根据提示词、首尾帧和时长生成视频。',
    inputSchema: generateVideoInputSchema,
    outputSchema: generateVideoOutputSchema,
  },
  generate_tts: {
    name: 'generate_tts',
    description: '根据文本、音色和演绎参数生成配音。',
    inputSchema: generateTtsInputSchema,
    outputSchema: generateTtsOutputSchema,
  },
  review_shot: {
    name: 'review_shot',
    description: '审核一个镜头的故事、画面、声音和一致性质量。',
    inputSchema: reviewShotInputSchema,
    outputSchema: reviewShotOutputSchema,
  },
  estimate_cost: {
    name: 'estimate_cost',
    description: '估算一组生成或审核操作的供应商调用量与成本。',
    inputSchema: estimateCostInputSchema,
    outputSchema: estimateCostOutputSchema,
  },
} as const satisfies { [Name in ToolName]: ToolContract<unknown, unknown, Name> }

export type ToolContractMap = typeof toolContracts
export type BoundToolMap = { [Name in ToolName]: DomainTool<
  z.infer<ToolContractMap[Name]['inputSchema']>,
  z.infer<ToolContractMap[Name]['outputSchema']>,
  Name
> }

function missingHandler(name: ToolName): never {
  throw new Error(`No handler was registered for domain tool: ${name}`)
}

/** Bind host implementations to the pure domain contracts. */
export function createDomainTools(handlers: PartialToolHandlers): BoundToolMap {
  return Object.fromEntries(TOOL_NAMES.map((name) => [name, {
    ...toolContracts[name],
    handler: (handlers[name] ?? (() => missingHandler(name))) as ToolHandler<unknown, unknown>,
  }])) as unknown as BoundToolMap
}

/** Return the bound tools in stable declaration order for SDK adapters. */
export function createToolList(handlers: PartialToolHandlers): Array<DomainTool<unknown, unknown>> {
  const bound = createDomainTools(handlers)
  return TOOL_NAMES.map((name) => bound[name] as DomainTool<unknown, unknown>)
}

// Compatibility aliases keep the public contract easy to discover from either vocabulary.
export const DOMAIN_TOOL_CONTRACTS = toolContracts
export const TOOLS = toolContracts
export const createTools = createDomainTools
