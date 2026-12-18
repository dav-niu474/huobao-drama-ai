export interface AgentLogEntry {
  id: string
  type: 'starting' | 'thinking' | 'tool_call' | 'tool_result' | 'tool_error' | 'text_output' | 'text_stream' | 'completed' | 'error'
  message: string
  timestamp: number
  stepNumber?: number
  toolCall?: {
    id: string
    name: string
    arguments: Record<string, unknown>
  }
  toolResult?: {
    name: string
    result?: unknown
    error?: string
  }
  textOutput?: string
  agentType?: string
  agentName?: string
  skillLoaded?: boolean
  duration?: number
  toolCalls?: unknown[]
  steps?: number
  /** Whether this is a streaming thinking entry that should be updated in place */
  isStreamingThinking?: boolean
}

export interface AgentExecutionPanelProps {
  /** Agent type identifier */
  agentType: string
  /** Agent display name */
  agentName: string
  /** Whether the agent is currently running */
  isRunning: boolean
  /** Log entries from SSE events */
  logs: AgentLogEntry[]
  /** Final result text */
  resultText?: string
  /** Persisted structured extraction results, loaded with the episode assets. */
  structuredAssets?: {
    characters?: Array<{ id: string; name: string; role?: string; gender?: string; age?: string; appearance?: string; personality?: string }>
    scenes?: Array<{ id: string; location: string; timeOfDay?: string; description?: string }>
    props?: Array<{ id: string; name: string; category?: string; description?: string }>
  }
  /** Total execution duration in ms */
  duration?: number
  /** Error message if any */
  error?: string | null
  /** Timestamp of the most recently completed execution restored from storage. */
  lastExecutedAt?: number
  /** Whether the panel is expanded by default */
  defaultExpanded?: boolean
}

