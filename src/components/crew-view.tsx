'use client'

import { AgentCorePanel } from '@/components/agent-core-panel'
import { CrewConfigPanel } from '@/components/crew-config-panel'

export function CrewView() {
  return <main className="mx-auto w-full max-w-7xl space-y-6 p-6">
    <header><h1 className="text-2xl font-semibold">剧组</h1><p className="mt-1 text-sm text-muted-foreground">配置剧组 Agent，并在需要时手动运行助手。</p></header>
    <CrewConfigPanel />
    <AgentCorePanel />
  </main>
}
