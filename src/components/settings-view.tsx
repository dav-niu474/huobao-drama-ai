'use client'

import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { UserMenu } from '@/components/user-menu'
import {
  ArrowLeft,
  Settings,
  Loader2,
  Info,
  Bot,
  Globe,
  Plug,
  Grid3x3,
  BarChart3,
} from 'lucide-react'


import { SidebarItem } from './settings/shared'
import { useSettingsView } from './settings/use-settings-view'
import { ProviderListPanel } from './settings/provider-list-panel'
import { SettingsContent } from './settings/settings-content'
import type { SettingsViewState } from './settings/types'
// ============================================================
// Main Settings View
// ============================================================

export function SettingsView() {
  const settings: SettingsViewState = useSettingsView()
  const {
    navigateToProjects, workspaceModels, setWorkspaceModel, toast, ts, tc,
    isAdmin, setIsAdmin, providersData, setProvidersData, presetsData, setPresetsData,
    userProvidersData, setUserProvidersData, hasDefaultData, setHasDefaultData, loading,
    setLoading, savingProvider, setSavingProvider, savingUserProvider, setSavingUserProvider,
    testingCategory, setTestingCategory, testResults, setTestResults, agentsList, setAgentsList,
    agentSaving, setAgentSaving, activeTab, setActiveTab, settingsTab, setSettingsTab,
    selectedProviderKey, setSelectedProviderKey, editingProvider, setEditingProvider,
    addingCustom, setAddingCustom, discoveredModels, setDiscoveredModels, discovering,
    setDiscovering, discoverError, setDiscoverError, editName, setEditName, editBaseUrl,
    setEditBaseUrl, editApiKey, setEditApiKey, editShowKey, setEditShowKey, editProtocol,
    setEditProtocol, editModel, setEditModel, testingCustom, setTestingCustom, customTestResult,
    setCustomTestResult, loadSettings, updateProvidersFromResponse, handleSetActive,
    handleSaveProvider, handleSaveUserProvider, handleDeleteUserProvider,
    handleSetActiveUserProvider, handleSaveAgent, handleTestConnection, getPresetStatus,
    handleEditProvider, handleAddCustom, handleCancelEdit, handleDiscoverModels,
    handleModelTypeChange, handleTestCustomConnection, handleSaveCustom, PROVIDER_PRESETS,
  } = settings

  return (
    <div className="flex-1 flex flex-col h-screen">
      {/* Header */}
      <header className="shrink-0 border-b border-border/50 bg-background/80 backdrop-blur-md z-10">
        <div className="px-4 sm:px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={navigateToProjects}
              className="text-muted-foreground hover:text-foreground -ml-2"
            >
              <ArrowLeft className="size-4" />
              <span className="hidden sm:inline">{tc('back')}</span>
            </Button>
            <Separator orientation="vertical" className="h-5" />
            <Settings className="size-4 text-primary" />
            <h1 className="text-base font-bold">{ts('platformSettings')}</h1>
          </div>
          <UserMenu />
        </div>
      </header>

      {/* 3-column layout */}
      {loading ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center space-y-3">
            <Loader2 className="size-8 animate-spin text-primary mx-auto" />
            <p className="text-sm text-muted-foreground">{ts('loadingSettings')}</p>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex min-h-0">
          {/* ============================================================ */}
          {/* Left Sidebar — Navigation                                    */}
          {/* ============================================================ */}
          <div className="w-56 border-r border-border/50 shrink-0 flex flex-col hidden md:flex">
            <div className="p-3 border-b border-border/50">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">
                Configuration
              </p>
            </div>
            <nav className="flex-1 p-2 space-y-0.5 overflow-y-auto">
              <SidebarItem
                icon={Plug}
                label="Providers"
                active={settingsTab === 'providers'}
                onClick={() => setSettingsTab('providers')}
              />
              {isAdmin && (
                <SidebarItem
                  icon={Bot}
                  label="Agents"
                  active={settingsTab === 'agents'}
                  onClick={() => setSettingsTab('agents')}
                />
              )}
              <SidebarItem
                icon={Grid3x3}
                label="Models"
                active={settingsTab === 'models'}
                onClick={() => setSettingsTab('models')}
              />
            </nav>
            <div className="p-3 border-t border-border/50">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium mb-2">
                Access
              </p>
              <div className="space-y-0.5">
                <SidebarItem
                  icon={BarChart3}
                  label="Usage"
                  active={settingsTab === 'usage'}
                  onClick={() => setSettingsTab('usage')}
                />
                <SidebarItem
                  icon={Globe}
                  label="API Keys"
                  active={settingsTab === 'apikeys'}
                  onClick={() => setSettingsTab('apikeys')}
                />
              </div>
            </div>
            <div className="p-3 border-t border-border/50">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium mb-2">
                System
              </p>
              <div className="space-y-0.5">
                <SidebarItem
                  icon={Info}
                  label="About"
                  active={settingsTab === 'about'}
                  onClick={() => setSettingsTab('about')}
                />
              </div>
            </div>
          </div>

          <ProviderListPanel settings={settings} />

          <SettingsContent settings={settings} />
        </div>
      )}
    </div>
  )
}
