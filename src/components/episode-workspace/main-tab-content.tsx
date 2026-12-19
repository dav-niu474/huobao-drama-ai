import type { ComponentProps, Dispatch, SetStateAction } from 'react'
import type { Drama, EpisodeDetail, Prop } from '@/lib/store'
import type { useToast } from '@/hooks/use-toast'
import { FileText, Film, Globe, Users, Clapperboard, LayoutGrid, Download } from 'lucide-react'
import { api } from '@/lib/api'
import type { MainTab, SettingsTab, FilmTab } from './types'
import { ScriptStudio } from '@/components/episode/script-studio'
import { StoryboardSeko } from '@/components/episode/storyboard-seko'
import { ExtractPanel } from '@/components/episode/extract-panel'
import { VoicePanel } from '@/components/episode/voice-panel'
import { CharImagesPanel } from '@/components/episode/char-images-panel'
import { SceneImagesPanel } from '@/components/episode/scene-images-panel'
import { PropImagesPanel } from '@/components/episode/prop-images-panel'
import { Package } from 'lucide-react'
import { DubbingPanel } from '@/components/episode/dubbing-panel'
import { VideoPanel } from '@/components/episode/video-panel'
import { ComposePanel } from '@/components/episode/compose-panel'
import { TimelineEditor } from '@/components/episode/timeline-editor'
import { StudioWorkbench } from '@/components/studio-workbench'
import { ComposeExportPanel } from '@/components/compose-export-panel'

export interface EpisodeWorkspaceMainTabContentProps {
  mainTab: MainTab
  settingsTab: SettingsTab
  filmTab: FilmTab
  episode: EpisodeDetail | null
  episodeLoading: ComponentProps<typeof ScriptStudio>['episodeLoading']
  scriptContent: ComponentProps<typeof ScriptStudio>['scriptContent']
  setScriptContent: ComponentProps<typeof ScriptStudio>['onScriptContentChange']
  handleSaveScript: ComponentProps<typeof ScriptStudio>['onSaveDraft']
  handleGenerateScript: ComponentProps<typeof ScriptStudio>['onGenerate']
  scriptGenerating: ComponentProps<typeof ScriptStudio>['generating']
  saving: ComponentProps<typeof ScriptStudio>['saving']
  rawContent: ComponentProps<typeof ScriptStudio>['rawContent']
  setMainTab: Dispatch<SetStateAction<MainTab>>
  setSettingsTab: Dispatch<SetStateAction<SettingsTab>>
  setFilmTab: Dispatch<SetStateAction<FilmTab>>
  selectedDramaId: string | null
  handleNovelSplitDone: ComponentProps<typeof ScriptStudio>['onNovelSplitDone']
  characters: ComponentProps<typeof ExtractPanel>['characters']
  scenes: ComponentProps<typeof ExtractPanel>['scenes']
  props: ComponentProps<typeof ExtractPanel>['props']
  aiLoading: ComponentProps<typeof ExtractPanel>['aiLoading']
  agentExec: ComponentProps<typeof ExtractPanel>['agentExec']
  copiedField: ComponentProps<typeof ExtractPanel>['copiedField']
  handleExtract: ComponentProps<typeof ExtractPanel>['handleExtract']
  handleCopy: ComponentProps<typeof ExtractPanel>['handleCopy']
  setProps: Dispatch<SetStateAction<Prop[]>>
  importingAssets: ComponentProps<typeof ExtractPanel>['importingAssets']
  handleImportGlobalAssets: ComponentProps<typeof ExtractPanel>['onReimportGlobalAssets']
  fetchEpisode: () => Promise<void>
  generatingCharImg: ComponentProps<typeof CharImagesPanel>['generatingCharImg']
  batchProgress: ComponentProps<typeof CharImagesPanel>['batchProgress']
  uploadingField: ComponentProps<typeof CharImagesPanel>['uploadingField']
  handleGenerateCharSheet: ComponentProps<typeof CharImagesPanel>['handleGenerateCharSheet']
  handleGenerateCharImage: ComponentProps<typeof CharImagesPanel>['handleGenerateCharImage']
  handleGenerateAllCharImages: ComponentProps<typeof CharImagesPanel>['handleGenerateAllCharImages']
  handleUpload: ComponentProps<typeof CharImagesPanel>['handleUpload']
  generatingSceneImg: ComponentProps<typeof SceneImagesPanel>['generatingSceneImg']
  handleGenerateSceneImage: ComponentProps<typeof SceneImagesPanel>['handleGenerateSceneImage']
  handleGenerateAllSceneImages: ComponentProps<typeof SceneImagesPanel>['handleGenerateAllSceneImages']
  handleVoiceAssign: ComponentProps<typeof VoicePanel>['handleVoiceAssign']
  handleAssignVoice: ComponentProps<typeof VoicePanel>['handleAssignVoice']
  handleGenerateVoiceSample: ComponentProps<typeof VoicePanel>['handleGenerateVoiceSample']
  voiceSamples: ComponentProps<typeof VoicePanel>['voiceSamples']
  generatingSample: ComponentProps<typeof VoicePanel>['generatingSample']
  storyboardProps: ComponentProps<typeof StoryboardSeko>
  currentDrama: Drama | null
  storyboards: ComponentProps<typeof StoryboardSeko>['storyboards']
  selectedEpisodeId: string | null
  handleUpdateStoryboard: ComponentProps<typeof TimelineEditor>['onUpdateStoryboard']
  handleComposeShot: ComponentProps<typeof ComposePanel>['handleComposeShot']
  handleComposeAll: ComponentProps<typeof ComposePanel>['handleComposeAll']
  composing: ComponentProps<typeof ComposePanel>['composing']
  composingAll: ComponentProps<typeof ComposePanel>['composingAll']
  previewMode: ComponentProps<typeof ComposePanel>['previewMode']
  currentPreviewShot: ComponentProps<typeof ComposePanel>['currentPreviewShot']
  exporting: ComponentProps<typeof ComposePanel>['exporting']
  previewVideoRef: ComponentProps<typeof ComposePanel>['previewVideoRef']
  previewAudioRef: ComponentProps<typeof ComposePanel>['previewAudioRef']
  perms: ComponentProps<typeof ComposePanel>['perms']
  merging: ComponentProps<typeof ComposePanel>['merging']
  ffmpegAvailable: ComponentProps<typeof ComposePanel>['ffmpegAvailable']
  handleStartPreview: ComponentProps<typeof ComposePanel>['handleStartPreview']
  handlePreviewEnded: ComponentProps<typeof ComposePanel>['handlePreviewEnded']
  toast: ReturnType<typeof useToast>['toast']
  generatingTts: ComponentProps<typeof DubbingPanel>['generatingTts']
  generatingAllTts: ComponentProps<typeof DubbingPanel>['generatingAllTts']
  handleGenerateTts: ComponentProps<typeof DubbingPanel>['handleGenerateTts']
  handleGenerateAllTts: ComponentProps<typeof DubbingPanel>['handleGenerateAllTts']
  generatingVideo: ComponentProps<typeof VideoPanel>['generatingVideo']
  handleGenerateVideo: ComponentProps<typeof VideoPanel>['handleGenerateVideo']
  handleGenerateAllVideos: ComponentProps<typeof VideoPanel>['handleGenerateAllVideos']
  handleExport: ComponentProps<typeof ComposePanel>['handleExport']
  handleServerMerge: ComponentProps<typeof ComposePanel>['handleServerMerge']
  setPreviewMode: ComponentProps<typeof ComposePanel>['setPreviewMode']
  setCurrentPreviewShot: ComponentProps<typeof ComposePanel>['setCurrentPreviewShot']
}

export function EpisodeWorkspaceMainTabContent(workspaceProps: EpisodeWorkspaceMainTabContentProps) {
  const { mainTab, settingsTab, filmTab, episode, episodeLoading, scriptContent, setScriptContent, handleSaveScript,
    handleGenerateScript, scriptGenerating, saving, rawContent, setMainTab, setSettingsTab, setFilmTab, selectedDramaId, handleNovelSplitDone,
    characters, scenes, props, aiLoading, agentExec, copiedField, handleExtract, handleCopy, setProps,
    importingAssets, handleImportGlobalAssets, fetchEpisode, generatingCharImg, batchProgress, uploadingField,
    handleGenerateCharSheet, handleGenerateCharImage, handleGenerateAllCharImages, handleUpload, generatingSceneImg,
    handleGenerateSceneImage, handleGenerateAllSceneImages, handleVoiceAssign, handleAssignVoice, handleGenerateVoiceSample,
    voiceSamples, generatingSample, storyboardProps, currentDrama, storyboards, selectedEpisodeId,
    handleUpdateStoryboard, handleComposeShot, handleComposeAll, composing, composingAll, previewMode, currentPreviewShot,
    exporting, previewVideoRef, previewAudioRef, perms, merging, ffmpegAvailable, handleStartPreview, handlePreviewEnded,
    toast, generatingTts, generatingAllTts, handleGenerateTts, handleGenerateAllTts, generatingVideo, handleGenerateVideo, handleGenerateAllVideos,
    handleExport, handleServerMerge, setPreviewMode, setCurrentPreviewShot,
  } = workspaceProps

  const renderSubTabs = (
    tabs: Array<{ key: string; label: string; icon?: React.ReactNode }>,
    active: string,
    onChange: (key: string) => void
  ) => (
    <div className="flex-shrink-0 flex flex-wrap items-center gap-1 px-3 py-1.5 border-b border-neutral-800/60 bg-neutral-950/80">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          onClick={() => onChange(tab.key)}
          className={`flex-shrink-0 flex items-center gap-1.5 h-7 px-2.5 rounded-md text-xs font-medium transition-colors ${
            active === tab.key
              ? 'bg-neutral-800 text-neutral-100'
              : 'text-neutral-500 hover:text-neutral-300 hover:bg-neutral-900'
          }`}
        >
          {tab.icon}
          {tab.label}
        </button>
      ))}
    </div>
  )

  const SETTINGS_TABS = [
    { key: 'extract', label: '角色场景', icon: <Users className="size-3.5" /> },
    { key: 'chars', label: '角色形象', icon: <FileText className="size-3.5" /> },
    { key: 'scenes', label: '场景图片', icon: <Film className="size-3.5" /> },
    { key: 'props', label: '道具图片', icon: <Package className="size-3.5" /> },
    { key: 'voice', label: '音色分配', icon: <Globe className="size-3.5" /> },
  ]

  const FILM_TABS = [
    { key: 'dubbing', label: '配音', icon: <Globe className="size-3.5" /> },
    { key: 'videos', label: '镜头视频', icon: <Film className="size-3.5" /> },
    { key: 'compose', label: '合成预览', icon: <Clapperboard className="size-3.5" /> },
    { key: 'timeline', label: '时间线', icon: <LayoutGrid className="size-3.5" /> },
    { key: 'export', label: '导出', icon: <Download className="size-3.5" /> },
  ]

  const renderMainTab = () => {
    // ── 剧本 ──
    if (mainTab === 'script') {
      return (
        <ScriptStudio
          key={episode?.id ?? 'no-episode'}
          episode={episode}
          episodeLoading={episodeLoading}
          scriptContent={scriptContent}
          onScriptContentChange={setScriptContent}
          onSaveDraft={handleSaveScript}
          onGenerate={handleGenerateScript}
          generating={scriptGenerating}
          saving={saving}
          rawContent={rawContent}
          onGoSettings={() => setMainTab('settings')}
          dramaId={selectedDramaId ?? undefined}
          onNovelSplitDone={handleNovelSplitDone}
        />
      )
    }

    // ── 设定 ──
    if (mainTab === 'settings') {
      return (
        <div className="flex-1 flex flex-col overflow-hidden dark">
          {renderSubTabs(SETTINGS_TABS, settingsTab, (k) => setSettingsTab(k as SettingsTab))}
          <div className="flex-1 min-h-0 overflow-hidden">
            {settingsTab === 'extract' && (
              <ExtractPanel
                characters={characters}
                scenes={scenes}
                props={props}
                aiLoading={aiLoading}
                isExtracting={agentExec.isRunning('extractor')}
                episode={episode}
                agentExec={agentExec}
                copiedField={copiedField}
                handleExtract={handleExtract}
                handleCopy={handleCopy}
                onUpdateProp={async (id, field, value) => {
                  try {
                    await api.props.update(id, { [field]: value })
                    setProps((prev) =>
                      prev.map((p) => (p.id === id ? { ...p, [field]: value } : p))
                    )
                  } catch (err) {
                    toast({ title: '更新道具失败', description: String(err), variant: 'destructive' })
                  }
                }}
                globalAssetsImported={episode?.globalAssetsImported ?? false}
                importingAssets={importingAssets}
                onReimportGlobalAssets={handleImportGlobalAssets}
                onRefresh={fetchEpisode}
              />
            )}
            {settingsTab === 'chars' && (
              <CharImagesPanel
                dramaId={selectedDramaId ?? undefined}
                episodeId={selectedEpisodeId ?? undefined}
                characters={characters}
                aiLoading={aiLoading}
                generatingCharImg={generatingCharImg}
                batchProgress={batchProgress}
                uploadingField={uploadingField}
                copiedField={copiedField}
                handleGenerateCharSheet={handleGenerateCharSheet}
                handleGenerateCharImage={handleGenerateCharImage}
                handleGenerateAllCharImages={handleGenerateAllCharImages}
                handleUpload={handleUpload}
                handleCopy={handleCopy}
                onRefresh={fetchEpisode}
              />
            )}
            {settingsTab === 'scenes' && (
              <SceneImagesPanel
                scenes={scenes}
                aiLoading={aiLoading}
                generatingSceneImg={generatingSceneImg}
                batchProgress={batchProgress}
                uploadingField={uploadingField}
                copiedField={copiedField}
                handleGenerateSceneImage={handleGenerateSceneImage}
                handleGenerateAllSceneImages={handleGenerateAllSceneImages}
                handleUpload={handleUpload}
                handleCopy={handleCopy}
              />
            )}
            {settingsTab === 'props' && (
              <PropImagesPanel
                props={props}
                aiLoading={aiLoading}
                uploadingField={uploadingField}
                handleUpload={handleUpload}
                onRefresh={fetchEpisode}
                dramaId={selectedDramaId ?? undefined}
                episodeId={selectedEpisodeId ?? undefined}
              />
            )}
            {settingsTab === 'voice' && (
              <VoicePanel
                characters={characters}
                aiLoading={aiLoading}
                agentExec={agentExec}
                activeStep={'voice'}
                handleVoiceAssign={handleVoiceAssign}
                handleAssignVoice={handleAssignVoice}
                handleGenerateVoiceSample={handleGenerateVoiceSample}
                voiceSamples={voiceSamples}
                generatingSample={generatingSample}
              />
            )}
          </div>
        </div>
      )
    }

    // ── 分镜 ──
    if (mainTab === 'storyboard') {
      return <StoryboardSeko {...storyboardProps} />
    }

    // ── 画布（StarStage 2.0 三栏工作台，只读渲染已有数据，不自动运行） ──
    if (mainTab === 'studio') {
      return (
        <div className="flex-1 min-h-0 overflow-hidden">
          <StudioWorkbench
            dramaTitle={currentDrama?.title}
            episode={episode ?? undefined}
            characters={characters}
            scenes={scenes}
            storyboards={storyboards}
          />
        </div>
      )
    }

    // ── 短片 ──
    return (
      <div className="flex-1 flex flex-col overflow-hidden dark">
        {renderSubTabs(FILM_TABS, filmTab, (k) => setFilmTab(k as FilmTab))}
        <div className="flex-1 min-h-0 overflow-hidden">
          {filmTab === 'dubbing' && (
            <DubbingPanel
              storyboards={storyboards}
              characters={characters}
              aiLoading={aiLoading}
              generatingTts={generatingTts}
              generatingAllTts={generatingAllTts}
              batchProgress={batchProgress}
              uploadingField={uploadingField}
              handleGenerateTts={handleGenerateTts}
              handleGenerateAllTts={handleGenerateAllTts}
              handleUpload={handleUpload}
            />
          )}
          {filmTab === 'videos' && (
            <VideoPanel
              storyboards={storyboards}
              aiLoading={aiLoading}
              generatingVideo={generatingVideo}
              batchProgress={batchProgress}
              uploadingField={uploadingField}
              copiedField={copiedField}
              handleGenerateVideo={handleGenerateVideo}
              handleGenerateAllVideos={handleGenerateAllVideos}
              handleUpload={handleUpload}
              handleCopy={handleCopy}
            />
          )}
          {filmTab === 'compose' && (
            <ComposePanel
              storyboards={storyboards}
              aiLoading={aiLoading}
              composing={composing}
              composingAll={composingAll}
              batchProgress={batchProgress}
              previewMode={previewMode}
              currentPreviewShot={currentPreviewShot}
              exporting={exporting}
              previewVideoRef={previewVideoRef}
              previewAudioRef={previewAudioRef}
              perms={perms}
              episodeVideoUrl={episode?.videoUrl ?? null}
              episodeDuration={episode?.duration ?? 0}
              merging={merging}
              ffmpegAvailable={ffmpegAvailable}
              handleComposeShot={handleComposeShot}
              handleComposeAll={handleComposeAll}
              handleStartPreview={handleStartPreview}
              handlePreviewEnded={handlePreviewEnded}
              handleExport={handleExport}
              handleServerMerge={handleServerMerge}
              setPreviewMode={setPreviewMode}
              setCurrentPreviewShot={setCurrentPreviewShot}
            />
          )}
          {filmTab === 'timeline' && (
            <TimelineEditor
              storyboards={storyboards}
              episodeId={selectedEpisodeId || ''}
              dramaId={selectedDramaId || ''}
              onSelectStoryboard={(sb) => {
                setMainTab('storyboard')
              }}
              onUpdateStoryboard={handleUpdateStoryboard}
              onReorderStoryboards={async (orderedIds) => {
                try {
                  await api.storyboards.reorder(selectedEpisodeId!, orderedIds)
                  await fetchEpisode()
                } catch (err) {
                  throw err
                }
              }}
            />
          )}
          {filmTab === 'export' && (
            <div className="h-full overflow-auto">
              <ComposeExportPanel storyboards={storyboards} title={currentDrama?.title} />
            </div>
          )}
        </div>
      </div>
    )
  }


  return renderMainTab()
}
