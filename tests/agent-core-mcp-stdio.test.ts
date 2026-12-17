import { describe, expect, it, vi } from 'vitest'
import { createMcpStdioServer } from '../packages/agent-core/src/mcp-stdio'
import { TOOL_NAMES, type PartialToolHandlers } from '../packages/agent-core/src/tools'

const handlers: PartialToolHandlers = {
  generate_image: vi.fn(async () => ({ taskId: 'image-task-1', status: 'queued' })),
}

describe('MCP stdio JSON-RPC server', () => {
  it('initializes with MCP protocol and server information', async () => {
    const server = createMcpStdioServer({ handlers, serverInfo: { name: 'StarStage', version: '2.0.0' } })
    await expect(server.handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize' })).resolves.toEqual({
      jsonrpc: '2.0',
      id: 1,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'StarStage', version: '2.0.0' },
      },
    })
    await expect(server.handleMessage({ jsonrpc: '2.0', method: 'notifications/initialized' })).resolves.toBeNull()
    await expect(server.handleMessage({ jsonrpc: '2.0', id: 2, method: 'ping' })).resolves.toEqual({
      jsonrpc: '2.0', id: 2, result: {},
    })
  })

  it('lists every contract with a JSON Schema input definition', async () => {
    const server = createMcpStdioServer({ handlers })
    const response = await server.handleMessage({ jsonrpc: '2.0', id: 'list', method: 'tools/list' })
    const tools = (response as any).result.tools

    expect(tools.map((tool: any) => tool.name)).toEqual([...TOOL_NAMES])
    expect(tools.every((tool: any) => typeof tool.description === 'string' && tool.inputSchema.type === 'object')).toBe(true)
    expect(tools.find((tool: any) => tool.name === 'generate_image').inputSchema.required).toContain('prompt')
  })

  it('calls bound handlers and returns tool errors for missing handlers', async () => {
    const server = createMcpStdioServer({ handlers })
    const success = await server.handleMessage({
      jsonrpc: '2.0', id: 3, method: 'tools/call',
      params: { name: 'generate_image', arguments: { prompt: '雨中红伞' } },
    })
    expect(success).toMatchObject({
      jsonrpc: '2.0', id: 3,
      result: { structuredContent: { taskId: 'image-task-1', status: 'queued' } },
    })
    expect(handlers.generate_image).toHaveBeenCalledWith({ prompt: '雨中红伞', count: 1 }, { requestId: '3' })

    const unbound = await server.handleMessage({
      jsonrpc: '2.0', id: 4, method: 'tools/call',
      params: { name: 'generate_video', arguments: { prompt: '慢推镜头' } },
    })
    expect(unbound).toMatchObject({ result: { isError: true } })
    expect((unbound as any).result.content[0].text).toContain('generate_video')
  })

  it('returns invalid-params and method-not-found JSON-RPC errors', async () => {
    const server = createMcpStdioServer({ handlers })
    await expect(server.handleMessage({
      jsonrpc: '2.0', id: 5, method: 'tools/call',
      params: { name: 'generate_image', arguments: { prompt: '' } },
    })).resolves.toMatchObject({ error: { code: -32602 } })

    await expect(server.handleMessage({ jsonrpc: '2.0', id: 6, method: 'not/a/method' })).resolves.toMatchObject({
      error: { code: -32601 },
    })
  })
})
