import { z } from 'zod'
import type { AgentDefinition } from '../engine'

export const extractorOutputSchema = z.object({
  characters: z.array(z.object({
    name: z.string().min(1), role: z.enum(['protagonist', 'antagonist', 'supporting', 'minor']),
    gender: z.enum(['male', 'female', 'unknown']), age: z.string().optional(),
    appearance: z.string(), personality: z.string(), voiceStyle: z.string(), imagePrompt: z.string(),
  })),
  scenes: z.array(z.object({
    location: z.string().min(1), timeOfDay: z.enum(['day', 'night', 'dawn', 'dusk', 'morning', 'afternoon', 'evening']),
    description: z.string(), prompt: z.string(),
  })),
})

export const extractorAgent: AgentDefinition<z.infer<typeof extractorOutputSchema>> = {
  id: 'extractor', role: '影视剧本角色与场景提取专家',
  instructions: '专业影视剧本分析专家。提取全部角色与唯一场景。有对白的无名角色使用描述性名称。角色字段包括 name、role（protagonist/antagonist/supporting/minor）、gender、age、appearance、personality、voiceStyle、imagePrompt。imagePrompt 必须使用英文，描述身份、面部、发型、服装、姿态、光线、背景及画质。只依据剧本推断。场景字段包括 location、timeOfDay（day/night/dawn/dusk/morning/afternoon/evening）、description、英文绘图 prompt。按地点和时间去重，同地点不同时段保留。仅输出契约要求的 JSON。',
  skills: ['asset-extraction'], outputSchema: extractorOutputSchema,
}
