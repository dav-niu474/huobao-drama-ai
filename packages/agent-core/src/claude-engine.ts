import { query as sdkQuery, type Options, type Query } from '@anthropic-ai/claude-agent-sdk'
import type { AgentEngine, AgentEvent, RunAgentInput } from './engine'

type QueryFn = (params: { prompt: string; options?: Options }) => Query
export class ClaudeAgentEngine implements AgentEngine {
  constructor(private readonly queryFn: QueryFn = sdkQuery) {}

  async *runAgent<T>(input: RunAgentInput<T>): AsyncIterable<AgentEvent> {
    const env = { ...process.env }
    if (input.apiKey) env.ANTHROPIC_API_KEY = input.apiKey
    if (input.baseUrl) env.ANTHROPIC_BASE_URL = input.baseUrl
    const options: Options = {
      env, model: input.model, maxTurns: input.maxTurns, maxBudgetUsd: input.maxBudgetUsd,
      agents: Object.fromEntries(Object.entries(input.agent.subagents ?? {}).map(([name, sub]) => [name, {
        description: sub.description, prompt: sub.instructions, tools: sub.tools, skills: sub.skills,
      }])),
      additionalDirectories: input.skillDirectories,
      settingSources: input.skillDirectories?.length ? ['project'] : [],
      systemPrompt: input.agent.instructions,
      tools: input.tools?.map(tool => tool.name),
      mcpServers: input.mcpServers,
      allowedTools: Array.from(new Set([
        ...(input.tools?.map(tool => tool.name) ?? []),
        ...(input.allowedToolNames ?? []),
      ])),
      permissionMode: 'bypassPermissions',
    }
    try {
      for await (const message of this.queryFn({ prompt: input.prompt, options })) {
        const msg = message as any
        if (msg.type === 'assistant') {
          for (const block of msg.message?.content ?? []) {
            if (block.type === 'thinking') yield { type: 'thinking', message: block.thinking, agentId: input.agent.id }
            else if (block.type === 'text') yield { type: 'text', text: block.text, agentId: input.agent.id }
            else if (block.type === 'tool_use') yield { type: 'tool_call', id: block.id, name: block.name, arguments: block.input ?? {}, agentId: input.agent.id }
          }
        } else if (msg.type === 'user') {
          for (const block of msg.message?.content ?? []) if (block.type === 'tool_result') yield { type: 'tool_result', id: block.tool_use_id, name: block.name ?? '', result: block.content, error: block.is_error ? String(block.content) : undefined, agentId: input.agent.id }
        } else if (msg.type === 'result') {
          if (msg.subtype === 'success') {
            const raw = msg.result ?? ''
            let value: unknown = raw
            if (input.agent.outputSchema) {
              try { value = input.agent.outputSchema.parse(typeof raw === 'string' ? JSON.parse(raw) : raw) }
              catch (error) { yield { type: 'error', error: `Output validation failed: ${error instanceof Error ? error.message : String(error)}`, agentId: input.agent.id }; continue }
            }
            yield { type: 'result', value, costUsd: msg.total_cost_usd, turns: msg.num_turns, agentId: input.agent.id }
          } else yield { type: 'error', error: msg.errors?.join('\n') || msg.subtype || 'Agent failed', agentId: input.agent.id }
        }
      }
    } catch (error) { yield { type: 'error', error: error instanceof Error ? error.message : String(error), agentId: input.agent.id } }
  }
}
