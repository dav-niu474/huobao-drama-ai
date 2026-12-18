import { createSdkMcpServer, tool as sdkTool, type SdkMcpToolDefinition } from '@anthropic-ai/claude-agent-sdk'
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'
import {
  TOOL_NAMES,
  createDomainTools,
  type DomainTool,
  type PartialToolHandlers,
  type ToolName,
} from './tools'

export interface SdkMcpServerOptions {
  name?: string
  version?: string
  instructions?: string
  alwaysLoad?: boolean
  timeout?: number
}

export interface DomainMcpServerOptions extends SdkMcpServerOptions {
  handlers: PartialToolHandlers
}

function jsonText(value: unknown): string {
  const serialized = JSON.stringify(value)
  return serialized === undefined ? String(value) : serialized
}

function structured(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : { value }
}

function successResult(value: unknown): CallToolResult {
  return {
    content: [{ type: 'text', text: jsonText(value) }],
    structuredContent: structured(value),
  }
}

function errorResult(error: unknown): CallToolResult {
  const message = error instanceof Error ? error.message : String(error)
  return {
    isError: true,
    content: [{ type: 'text', text: message }],
  }
}

/**
 * Convert the seven domain contracts into Claude Agent SDK MCP tools.
 * Input and output validation stays at this boundary so the host handlers
 * remain ordinary application functions.
 */
export function createMcpTools(handlers: PartialToolHandlers): Array<SdkMcpToolDefinition<any>> {
  const bound = createDomainTools(handlers)
  return TOOL_NAMES.map((name) => createMcpTool(bound[name], name))
}

function createMcpTool(toolContract: DomainTool<any, any, ToolName>, name: ToolName): SdkMcpToolDefinition<any> {
  const inputSchema = toolContract.inputSchema as z.ZodObject<any>
  return sdkTool(
    name,
    toolContract.description,
    inputSchema.shape,
    async (rawInput: unknown, extra: unknown): Promise<CallToolResult> => {
      try {
        const input = toolContract.inputSchema.parse(rawInput)
        const output = await toolContract.handler(input, {
          sdk: extra,
          ...(extra && typeof extra === 'object' ? extra as Record<string, unknown> : {}),
        })
        return successResult(toolContract.outputSchema.parse(output))
      } catch (error) {
        return errorResult(error)
      }
    },
    { alwaysLoad: true },
  )
}

/** Build an in-process MCP server for Claude Agent SDK's `mcpServers` option. */
export function createDomainMcpServer(
  handlers: PartialToolHandlers,
  options: SdkMcpServerOptions = {},
) {
  const { name = 'starstage-agent-core', version = '1.0.0', ...serverOptions } = options
  return createSdkMcpServer({
    name,
    version,
    ...serverOptions,
    tools: createMcpTools(handlers),
  })
}

/** Object-form overload for callers that keep server configuration together. */
export function createMcpServer(options: DomainMcpServerOptions): ReturnType<typeof createDomainMcpServer>
export function createMcpServer(handlers: PartialToolHandlers, options?: SdkMcpServerOptions): ReturnType<typeof createDomainMcpServer>
export function createMcpServer(
  handlersOrOptions: PartialToolHandlers | DomainMcpServerOptions,
  options: SdkMcpServerOptions = {},
): ReturnType<typeof createDomainMcpServer> {
  if ('handlers' in handlersOrOptions) {
    const { handlers, ...serverOptions } = handlersOrOptions
    return createDomainMcpServer(handlers, serverOptions)
  }
  return createDomainMcpServer(handlersOrOptions, options)
}

export const createSdkMcpServerForTools = createDomainMcpServer
export const createAgentCoreMcpServer = createDomainMcpServer
