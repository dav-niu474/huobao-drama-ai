import type { AgentType } from '../types'
import type { AgentConfigRow } from './types'

export async function getAgentConfig(
  agentType: AgentType
): Promise<AgentConfigRow | null> {
  try {
    const { db } = await import('@/lib/db')
    const agentConfigModel = (db as any).agentConfig
    if (!agentConfigModel) return null

    const config = await agentConfigModel.findUnique({
      where: { agentType },
    })
    return config as AgentConfigRow | null
  } catch {
    // AgentConfig table might not exist yet
    return null
  }
}
