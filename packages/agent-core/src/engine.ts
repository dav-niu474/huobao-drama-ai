import type { Options } from '@anthropic-ai/claude-agent-sdk'
import type { z } from 'zod'

export interface AgentTool { name: string; description: string; inputSchema?: Record<string, unknown> }
export interface AgentDefinition<T = unknown> {
  id: string; role: string; instructions: string; tools?: AgentTool[]
  subagents?: Record<string, { description: string; instructions: string; tools?: string[]; skills?: string[] }>
  skills?: string[]; outputSchema?: z.ZodType<T>
}
export interface RunAgentInput<T = unknown> {
  agent: AgentDefinition<T>; prompt: string; tools?: AgentTool[]
  skillDirectories?: string[]; maxTurns?: number; maxBudgetUsd?: number
  apiKey?: string; baseUrl?: string; model?: string
  /** MCP servers passed through to the Claude Agent SDK. */
  mcpServers?: Options['mcpServers']
  /** Additional SDK tool names, such as mcp__server__tool. */
  allowedToolNames?: string[]
}
export type AgentEvent =
  | { type: 'thinking'; message: string; agentId?: string }
  | { type: 'tool_call'; id: string; name: string; arguments: Record<string, unknown>; agentId?: string }
  | { type: 'tool_result'; id?: string; name: string; result?: unknown; error?: string; agentId?: string }
  | { type: 'text'; text: string; agentId?: string }
  | { type: 'result'; value: unknown; costUsd?: number; turns?: number; agentId?: string }
  | { type: 'error'; error: string; agentId?: string }
export interface AgentEngine { runAgent<T>(input: RunAgentInput<T>): AsyncIterable<AgentEvent> }
