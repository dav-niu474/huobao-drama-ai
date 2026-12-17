'use client'

import { useState } from 'react'
import { Bot, FolderKanban, Library, PanelLeftClose, PanelLeftOpen, Settings, Users } from 'lucide-react'
import { useAppStore } from '@/lib/store'
import { activeNavForView, NAV_ITEMS } from '@/lib/app-nav'
import type { AppNavId } from '@/lib/app-nav'

const icons = { projects: FolderKanban, assets: Library, actors: Users, crew: Bot, settings: Settings }

export function AppShell({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false)
  const view = useAppStore((s) => s.view)
  const navigate = {
    projects: useAppStore((s) => s.navigateToProjects),
    assets: useAppStore((s) => s.navigateToAssetLibrary),
    actors: useAppStore((s) => s.navigateToActors),
    crew: useAppStore((s) => s.navigateToCrew),
    settings: useAppStore((s) => s.navigateToSettings),
  }
  const active = activeNavForView(view)
  const go = (id: AppNavId) => navigate[id]()

  return (
    <div className="flex h-full min-h-0 w-full">
      <aside className={`flex shrink-0 flex-col border-r border-border/60 bg-background transition-[width] ${collapsed ? 'w-14' : 'w-56'}`}>
        <div className={`flex h-14 items-center ${collapsed ? 'justify-center' : 'justify-between px-3'}`}>
          {!collapsed && <span className="truncate text-sm font-semibold">星幕剧场 <span className="text-muted-foreground">StarStage</span></span>}
          <button type="button" onClick={() => setCollapsed((value) => !value)} className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={collapsed ? '展开导航' : '折叠导航'}>
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          </button>
        </div>
        <nav className="flex flex-col gap-1 px-2">
          {NAV_ITEMS.map((item) => {
            const Icon = icons[item.id]
            const selected = active === item.id
            return <button key={item.id} type="button" onClick={() => go(item.id)} title={collapsed ? item.label : undefined} aria-current={selected ? 'page' : undefined} className={`flex h-9 items-center gap-3 rounded-md px-2 text-left text-sm ${selected ? 'bg-primary/10 font-medium text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground'} ${collapsed ? 'justify-center' : ''}`}>
              <Icon className="size-4 shrink-0" />{!collapsed && <span>{item.label}</span>}
            </button>
          })}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  )
}
