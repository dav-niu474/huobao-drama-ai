'use client'

import { useRef, useEffect } from 'react'
import { useTranslations } from 'next-intl'
import { SessionProvider, useSession } from 'next-auth/react'
import { useAppStore } from '@/lib/store'
import { AuthView } from '@/components/auth-view'
import { ProjectListView } from '@/components/project-list'
import { ProjectDetailView } from '@/components/project-detail'
import { EpisodeWorkspace } from '@/components/episode-workspace'
import { SettingsView } from '@/components/settings-view'
import { AssetLibraryView } from '@/components/asset-library-view'
import { ScriptWorkbench } from '@/components/script-workbench'
import { AssetWorkbench } from '@/components/asset-workbench'
import { MarketplacePage } from '@/components/marketplace/marketplace-page'
import { SeriesPanel } from '@/components/series-panel'
import { AppShell } from '@/components/app-shell'
import { ActorsView } from '@/components/actors-view'
import { CrewView } from '@/components/crew-view'
import { ErrorBoundary } from '@/components/error-boundary'
import { Loader2 } from 'lucide-react'

// ════════════════════════════════════════════════════════════
// ViewRouter — pure switch/case, renders only one component
// ════════════════════════════════════════════════════════════

function ViewRouter({ view }: { view: string }) {
  switch (view) {
    case 'projects':
      return <ProjectListView />
    case 'project-detail':
      return <ProjectDetailView />
    case 'script-workbench':
      return <ScriptWorkbench />
    case 'asset-workbench':
      return <AssetWorkbench />
    case 'episode-workspace':
      return <EpisodeWorkspace />
    case 'settings':
      return <SettingsView />
    case 'asset-library':
      return <AssetLibraryView />
    case 'marketplace':
      return <MarketplacePage />
    case 'series':
      return <SeriesPanel />
    case 'actors':
      return <ActorsView />
    case 'crew':
      return <CrewView />
    default:
      return <ProjectListView />
  }
}

// ════════════════════════════════════════════════════════════
// Fullscreen views — manage their own scrolling and layout
// ════════════════════════════════════════════════════════════

const FULLSCREEN_VIEWS = new Set([
  'script-workbench',
  'asset-workbench',
  'episode-workspace',
  'series',
])

// ════════════════════════════════════════════════════════════
// AuthGuard
// ════════════════════════════════════════════════════════════

function AuthGuard() {
  const { data: session, status } = useSession()
  const view = useAppStore((s) => s.view)
  const hydrateWorkspaceModels = useAppStore((s) => s.hydrateWorkspaceModels)
  const t = useTranslations('common')

  // ★ 保险：一旦 session 曾经存在过，就绝不卸载 ViewRouter
  const hasEverHadSession = useRef(false)

  useEffect(() => {
    if (session) {
      hasEverHadSession.current = true
    }
  }, [session])

  // Hydrate workspaceModels from localStorage after mount to avoid SSR mismatch
  useEffect(() => {
    hydrateWorkspaceModels()
  }, [hydrateWorkspaceModels])

  // 首次加载（从未拿到过 session）：显示 loading
  if (status === 'loading' && !hasEverHadSession.current) {
    return (
      <div className="h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="size-8 animate-spin text-primary" />
          <span className="text-sm text-muted-foreground">{t('loading')}</span>
        </div>
      </div>
    )
  }

  // 没有 session 且之前也没有拿到过 → 显示登录页
  if (!session && !hasEverHadSession.current) {
    return <AuthView />
  }

  // ★★★ 核心：永远同一个 DOM 结构 ★★★
  const isFullscreen = FULLSCREEN_VIEWS.has(view)

  return (
    <div className="h-screen flex flex-col bg-background overflow-hidden">
      <AppShell>
        <div className={`flex-1 min-h-0 ${isFullscreen ? 'overflow-hidden' : 'overflow-auto'}`}>
          <ViewRouter view={view} key={view} />
        </div>
        {!isFullscreen && (
          <footer className="shrink-0 border-t border-border/50 py-4 text-center text-xs text-muted-foreground">
            <span className="opacity-80">星幕剧场 StarStage &copy; {new Date().getFullYear()}</span>
          </footer>
        )}
      </AppShell>
    </div>
  )
}

export default function Home() {
  return (
    <SessionProvider refetchInterval={0} refetchOnWindowFocus={false}>
      <ErrorBoundary>
        <AuthGuard />
      </ErrorBoundary>
    </SessionProvider>
  )
}
