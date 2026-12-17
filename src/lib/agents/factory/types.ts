// Shared types for agent factory modules.

export interface ToolCallMessage {
  id: string
  type: 'function'
  function: {
    name: string
    arguments: string
  }
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string | null
  tool_calls?: ToolCallMessage[]
  tool_call_id?: string
}

export interface AgentProgressEvent {
  /** Event type: starting, thinking, tool_call, tool_result, tool_error, text_output, text_stream, completed, error */
  type: string
  /** Human-readable message */
  message: string
  /** Timestamp */
  timestamp: number
  /** Tool call details (for tool_call events) */
  toolCall?: {
    id: string
    name: string
    arguments: Record<string, unknown>
  }
  /** Tool result details (for tool_result/tool_error events) */
  toolResult?: {
    name: string
    result?: unknown
    error?: string
  }
  /** LLM text output (for text_output events) */
  textOutput?: string
  /** Step number */
  stepNumber?: number
  /** Agent type */
  agentType?: string
  /** Agent display name */
  agentName?: string
  /** Skill loaded status */
  skillLoaded?: boolean
}

export type AgentProgressCallback = (event: AgentProgressEvent) => void

export interface AgentConfigRow {
  systemPrompt: string | null
  model: string | null
  temperature: number
  maxTokens: number
  isActive: boolean
}

