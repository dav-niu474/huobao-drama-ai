import type { AgentLogEntry } from '@/components/agent-execution-panel'

export interface ExecutionRow {
  entry: AgentLogEntry
  result?: AgentLogEntry
}

/** Pair each response once, in event order. SSE results carry a name, not a call ID. */
export function buildExecutionRows(logs: AgentLogEntry[]): ExecutionRow[] {
  const rows: ExecutionRow[] = []
  const pending: ExecutionRow[] = []

  for (const entry of logs) {
    if ((entry.type === 'tool_result' || entry.type === 'tool_error') && entry.toolResult) {
      const index = pending.findIndex(row =>
        row.entry.toolCall?.name === entry.toolResult?.name &&
        (entry.stepNumber === undefined || row.entry.stepNumber === undefined || row.entry.stepNumber === entry.stepNumber)
      )
      if (index !== -1) {
        pending[index].result = entry
        pending.splice(index, 1)
        continue
      }
    }

    const row: ExecutionRow = { entry }
    rows.push(row)
    if (entry.type === 'tool_call' && entry.toolCall) pending.push(row)
  }

  return rows
}
