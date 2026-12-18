import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  TOOL_NAMES,
  createDomainTools,
  estimateCostInputSchema,
  generateImageInputSchema,
  type ToolHandlers,
} from '../packages/agent-core/src/tools'
import { createMcpTools } from '../packages/agent-core/src/mcp'

const handlers: ToolHandlers = {
  read_script: vi.fn(async (input) => ({ episodeId: input.episodeId, content: '第一集剧本' })),
  query_assets: vi.fn(async () => ({ assets: [{ id: 'character-1', type: 'character', name: '林夏' }] })),
  generate_image: vi.fn(async () => ({ taskId: 'image-task-1', status: 'queued' })),
  generate_video: vi.fn(async () => ({ videoUrl: 'https://cdn.example/video.mp4', status: 'completed' })),
  generate_tts: vi.fn(async () => ({ audioUrl: 'https://cdn.example/voice.mp3', status: 'completed' })),
  review_shot: vi.fn(async () => ({ status: 'pass', passed: true, score: 96, issues: [] })),
  estimate_cost: vi.fn(async () => ({ currency: 'USD', totalCostUsd: 0.12 })),
}

describe('agent-core domain tools', () => {
  beforeEach(() => vi.clearAllMocks())

  it('exposes the seven stable contracts and validates inputs', () => {
    expect(TOOL_NAMES).toEqual([
      'read_script', 'query_assets', 'generate_image', 'generate_video',
      'generate_tts', 'review_shot', 'estimate_cost',
    ])
    expect(generateImageInputSchema.safeParse({ prompt: 'a cinematic close-up' }).success).toBe(true)
    expect(generateImageInputSchema.safeParse({ prompt: '' }).success).toBe(false)
    expect(estimateCostInputSchema.safeParse({ operations: [{ type: 'image' }] }).success).toBe(true)
    expect(estimateCostInputSchema.safeParse({}).success).toBe(false)
  })

  it('binds fake host handlers without touching storage', async () => {
    const tools = createDomainTools(handlers)
    const result = await tools.generate_image.handler({ prompt: 'red umbrella' }, { requestId: 'test' })
    expect(result).toMatchObject({ taskId: 'image-task-1' })
    expect(handlers.generate_image).toHaveBeenCalledWith({ prompt: 'red umbrella' }, { requestId: 'test' })
  })

  it('converts contracts to MCP tools with input and output validation', async () => {
    const mcpTools = createMcpTools(handlers)
    expect(mcpTools.map((entry) => entry.name)).toEqual([...TOOL_NAMES])

    const imageTool = mcpTools.find((entry) => entry.name === 'generate_image')!
    const imageResult = await imageTool.handler({ prompt: 'a red umbrella' }, {})
    expect(imageResult.isError).not.toBe(true)
    expect(imageResult.structuredContent).toMatchObject({ taskId: 'image-task-1' })

    const invalidResult = await imageTool.handler({ prompt: '' }, {})
    expect(invalidResult.isError).toBe(true)
    expect(handlers.generate_image).toHaveBeenCalledTimes(1)

    const reviewTool = mcpTools.find((entry) => entry.name === 'review_shot')!
    const reviewResult = await reviewTool.handler({ shotId: 'shot-1' }, {})
    expect(reviewResult.structuredContent).toMatchObject({ status: 'pass', score: 96 })
  })

  it('invokes each injected handler and returns validated structured results', async () => {
    const mcpTools = createMcpTools(handlers)
    const inputs: Record<(typeof TOOL_NAMES)[number], Record<string, unknown>> = {
      read_script: { episodeId: 'episode-1' },
      query_assets: { query: '林夏' },
      generate_image: { prompt: '林夏在雨中' },
      generate_video: { prompt: 'slow push-in', shotId: 'shot-1' },
      generate_tts: { text: '我回来了', voiceId: 'warm-female' },
      review_shot: { shotId: 'shot-1' },
      estimate_cost: { operations: [{ type: 'image', quantity: 2 }] },
    }

    for (const entry of mcpTools) {
      const result = await entry.handler(inputs[entry.name as (typeof TOOL_NAMES)[number]], {})
      expect(result.isError).not.toBe(true)
      expect(result.structuredContent).toBeDefined()
    }

    for (const handler of Object.values(handlers)) expect(handler).toHaveBeenCalledTimes(1)
  })
})
