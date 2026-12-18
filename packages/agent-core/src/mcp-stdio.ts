import { createInterface } from 'node:readline'
import { TOOL_NAMES, toolContracts, type PartialToolHandlers, type ToolName } from './tools'

export interface McpStdioServerInfo {
  name: string
  version: string
}

export interface CreateMcpStdioServerOptions {
  handlers: PartialToolHandlers
  serverInfo?: McpStdioServerInfo
}

type JsonRpcId = string | number | null
interface JsonRpcResponse {
  jsonrpc: '2.0'
  id: JsonRpcId
  result?: unknown
  error?: { code: number; message: string; data?: unknown }
}

const defaultServerInfo: McpStdioServerInfo = {
  name: 'starstage-agent-core',
  version: '1.0.0',
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function jsonText(value: unknown): string {
  const serialized = JSON.stringify(value)
  return serialized === undefined ? String(value) : serialized
}

function errorResponse(id: JsonRpcId, code: number, message: string, data?: unknown): JsonRpcResponse {
  return {
    jsonrpc: '2.0',
    id,
    error: data === undefined ? { code, message } : { code, message, data },
  }
}

function toolError(message: string) {
  return {
    isError: true,
    content: [{ type: 'text', text: message }],
  }
}

/** 建立可由 stdio 或其他传输层调用的 MCP JSON-RPC 服务端核心。 */
export function createMcpStdioServer({ handlers, serverInfo = defaultServerInfo }: CreateMcpStdioServerOptions) {
  async function handleMessage(msg: unknown): Promise<JsonRpcResponse | null> {
    if (!isRecord(msg) || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
      return errorResponse(null, -32600, 'Invalid Request')
    }

    const hasId = Object.prototype.hasOwnProperty.call(msg, 'id')
    const rawId = msg.id
    const validId = rawId === null || typeof rawId === 'string' || typeof rawId === 'number'
    if (hasId && !validId) return errorResponse(null, -32600, 'Invalid Request')
    const id = hasId ? rawId as JsonRpcId : null
    const method = msg.method
    const params = msg.params
    if (params !== undefined && !isRecord(params)) {
      return hasId ? errorResponse(id, -32602, 'Invalid params') : null
    }

    if (method === 'notifications/initialized') return null

    if (method === 'initialize') {
      return hasId ? {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo,
        },
      } : null
    }

    if (method === 'ping') {
      return hasId ? { jsonrpc: '2.0', id, result: {} } : null
    }

    if (method === 'tools/list') {
      const tools = TOOL_NAMES.map((name) => {
        const contract = toolContracts[name]
        return {
          name: contract.name,
          description: contract.description,
          inputSchema: contract.inputSchema.toJSONSchema(),
        }
      })
      return hasId ? { jsonrpc: '2.0', id, result: { tools } } : null
    }

    if (method === 'tools/call') {
      const callParams = params ?? {}
      const name = callParams.name
      if (typeof name !== 'string' || !TOOL_NAMES.includes(name as ToolName)) {
        return hasId ? errorResponse(id, -32602, 'Invalid params', '未知工具名称') : null
      }
      const toolName = name as ToolName
      const args = callParams.arguments === undefined ? {} : callParams.arguments
      if (!isRecord(args)) {
        return hasId ? errorResponse(id, -32602, 'Invalid params', 'arguments 必须是 JSON 对象') : null
      }

      const contract = toolContracts[toolName]
      const parsedInput = contract.inputSchema.safeParse(args)
      if (!parsedInput.success) {
        return hasId ? errorResponse(id, -32602, 'Invalid params', parsedInput.error.issues) : null
      }

      const handler = handlers[toolName] as ((input: unknown, context: { requestId?: string }) => unknown | Promise<unknown>) | undefined
      if (!handler) {
        return hasId ? {
          jsonrpc: '2.0',
          id,
          result: toolError(`未绑定工具处理器：${toolName}`),
        } : null
      }

      try {
        const output = await handler(parsedInput.data, {
          ...(hasId && id !== null ? { requestId: String(id) } : {}),
        })
        const parsedOutput = contract.outputSchema.parse(output)
        const structuredContent = isRecord(parsedOutput) ? parsedOutput : { value: parsedOutput }
        const result = {
          content: [{ type: 'text', text: jsonText(parsedOutput) }],
          structuredContent,
        }
        return hasId ? { jsonrpc: '2.0', id, result } : null
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        return hasId ? { jsonrpc: '2.0', id, result: toolError(message) } : null
      }
    }

    return hasId ? errorResponse(id, -32601, 'Method not found') : null
  }

  return { handleMessage }
}

/** 从 stdin 按行接收 JSON-RPC 消息，并将响应写入 stdout。 */
export async function runStdio(handlers: PartialToolHandlers): Promise<void> {
  const server = createMcpStdioServer({ handlers })
  const lines = createInterface({ input: process.stdin, crlfDelay: Infinity })

  for await (const line of lines) {
    if (!line.trim()) continue
    let message: unknown
    try {
      message = JSON.parse(line)
    } catch {
      process.stdout.write(`${JSON.stringify(errorResponse(null, -32700, 'Parse error'))}\n`)
      continue
    }

    const response = await server.handleMessage(message)
    if (response !== null) process.stdout.write(`${JSON.stringify(response)}\n`)
  }
}
