'use client'

import { ActorStudio } from '@/components/actor-studio'
import { ActorMarketPanel } from '@/components/actor-market-panel'

export function ActorsView() {
  return <main className="mx-auto w-full max-w-7xl space-y-6 p-6">
    <header><h1 className="text-2xl font-semibold">AI 演员</h1><p className="mt-1 text-sm text-muted-foreground">创建演员模型、生成定妆照，并浏览演员市场。</p></header>
    <ActorStudio />
    <ActorMarketPanel />
  </main>
}
