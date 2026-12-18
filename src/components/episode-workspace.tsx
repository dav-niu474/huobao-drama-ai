'use client'

import { motion, AnimatePresence } from 'framer-motion'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Loader2, ChevronRight } from 'lucide-react'
import { ResultDialog, EMPTY_RESULT_DIALOG } from '@/components/episode/result-dialog'
import { EpisodeSplitDialog } from '@/components/episode/episode-split-dialog'
import { EpisodeWorkspaceTopBar } from '@/components/episode-workspace/top-bar'
import { useEpisodeWorkspace } from '@/components/episode-workspace/use-episode-workspace'
import { EpisodeWorkspaceMainTabContent } from '@/components/episode-workspace/main-tab-content'
import type { PipelineStepKey } from '@/components/episode/types'
import { panelVariants } from '@/components/episode/helpers'
import { ImageCostConfirmDialog } from '@/components/image-cost-confirm'

export function EpisodeWorkspace() {
  const {
    selectedDramaId, selectedEpisodeId, currentEpisode, currentDrama, mainTab, setMainTab, settingsTab,
    setSettingsTab, filmTab, setFilmTab, scriptGenerating, switchingEpisode, episodeLoading, splitOpen,
    setSplitOpen, rawContent, scriptContent, setScriptContent, pendingNav, setPendingNav, epQuery,
    setEpQuery, renumbering, characters, scenes, props, setProps, storyboards, saving, generatingCharImg,
    generatingSceneImg, generatingShotImg, generatingVideo, generatingTts, copiedField, uploadingField,
    resultDialog, setResultDialog, agentOpen, setAgentOpen, importingAssets, pipelineStatus, voiceSamples,
    generatingSample, agentExec, batchProgress, generatingAllTts, composing, composingAll, ffmpegAvailable,
    merging, previewMode, currentPreviewShot, exporting, previewVideoRef, previewAudioRef, gridState,
    workspaceModels, isConfigLocked, pipelineCompletedCount, pipelineTotalCount, handleLockConfig,
    handleUnlockConfig, fetchEpisode, handleSaveScript, handleGenerateScript, requestNav,
    handleSaveAndContinue, handleDiscardAndContinue, handleRenumber, handleSwitchEpisode,
    handleNovelSplitDone, handleExtract, handleVoiceAssign, handleAssignVoice, handleGenerateVoiceSample,
    handleGenerateStoryboard, handleEnhanceShotPrompt, handleUpdateStoryboard, handleGenerateSceneImage,
    handleGenerateCharImage, handleGenerateCharSheet, handleGenerateShotImage, handleGenerateAllImages,
    handleGridGenerate, handleGenerateVideo, handleGenerateTts, handleGenerateAllVideos,
    handleGenerateAllCharImages, handleGenerateAllSceneImages, handleCopy, handleImportGlobalAssets,
    handleUpload, handleGenerateAllTts, handleComposeShot, handleComposeAll, handleStartPreview,
    handlePreviewEnded, handleExport, handleServerMerge, nextAction, tabDone, dramaTitle, episodeTitle,
    sortedEpisodes, filteredEpisodes, prevEpisode, nextEpisode, hasNumberingGaps, toast, perms, aiLoading,
    setPreviewMode, setCurrentPreviewShot,
  } = useEpisodeWorkspace()
  const episode = currentEpisode

  const storyboardProps = {
    storyboards,
    aiLoading,
    isStoryboarding: agentExec.isRunning('storyboard_breaker'),
    episode,
    agentExec,
    generatingShotImg,
    generatingVideo,
    generatingTts,
    generatingAllTts,
    batchProgress,
    uploadingField,
    copiedField,
    gridState,
    activePipelineStep: 'script:storyboard' as PipelineStepKey,
    handleGenerateStoryboard,
    handleEnhanceShotPrompt,
    handleGenerateAllImages,
    handleGenerateAllVideos,
    handleGenerateShotImage,
    handleGenerateVideo,
    handleGenerateTts,
    handleGenerateAllTts,
    handleUpload,
    handleCopy,
    handleUpdateStoryboard,
    handleGridGenerate,
    onRefresh: fetchEpisode,
    workspaceModels,
  }

  const renderMainTab = () => (
    <EpisodeWorkspaceMainTabContent
      mainTab={mainTab} settingsTab={settingsTab} filmTab={filmTab} episode={episode}
      episodeLoading={episodeLoading} scriptContent={scriptContent} setScriptContent={setScriptContent}
      handleSaveScript={handleSaveScript} handleGenerateScript={handleGenerateScript} scriptGenerating={scriptGenerating}
      saving={saving} rawContent={rawContent} setMainTab={setMainTab} setSettingsTab={setSettingsTab} setFilmTab={setFilmTab}
      selectedDramaId={selectedDramaId} handleNovelSplitDone={handleNovelSplitDone} characters={characters} scenes={scenes}
      props={props} aiLoading={aiLoading} agentExec={agentExec} copiedField={copiedField} handleExtract={handleExtract}
      handleCopy={handleCopy} setProps={setProps} importingAssets={importingAssets} handleImportGlobalAssets={handleImportGlobalAssets}
      fetchEpisode={fetchEpisode} generatingCharImg={generatingCharImg} batchProgress={batchProgress} uploadingField={uploadingField}
      handleGenerateCharSheet={handleGenerateCharSheet} handleGenerateCharImage={handleGenerateCharImage}
      handleGenerateAllCharImages={handleGenerateAllCharImages} handleUpload={handleUpload} generatingSceneImg={generatingSceneImg}
      handleGenerateSceneImage={handleGenerateSceneImage} handleGenerateAllSceneImages={handleGenerateAllSceneImages}
      handleVoiceAssign={handleVoiceAssign} handleAssignVoice={handleAssignVoice} handleGenerateVoiceSample={handleGenerateVoiceSample}
      voiceSamples={voiceSamples} generatingSample={generatingSample} storyboardProps={storyboardProps} currentDrama={currentDrama}
      storyboards={storyboards} selectedEpisodeId={selectedEpisodeId} handleUpdateStoryboard={handleUpdateStoryboard}
      handleComposeShot={handleComposeShot} handleComposeAll={handleComposeAll} composing={composing} composingAll={composingAll}
      previewMode={previewMode} currentPreviewShot={currentPreviewShot} exporting={exporting} previewVideoRef={previewVideoRef}
      previewAudioRef={previewAudioRef} perms={perms} merging={merging} ffmpegAvailable={ffmpegAvailable}
      handleStartPreview={handleStartPreview} handlePreviewEnded={handlePreviewEnded} handleExport={handleExport}
      handleServerMerge={handleServerMerge} setPreviewMode={setPreviewMode} setCurrentPreviewShot={setCurrentPreviewShot}
      toast={toast} generatingTts={generatingTts} generatingAllTts={generatingAllTts} handleGenerateTts={handleGenerateTts}
      handleGenerateAllTts={handleGenerateAllTts} generatingVideo={generatingVideo} handleGenerateVideo={handleGenerateVideo}
      handleGenerateAllVideos={handleGenerateAllVideos}
    />
  )

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-neutral-950 text-neutral-200">
      {/* ── Top Bar ────────────────────────────────────────── */}
      <EpisodeWorkspaceTopBar
        selectedDramaId={selectedDramaId} selectedEpisodeId={selectedEpisodeId} dramaTitle={dramaTitle}
        episodeTitle={episodeTitle} episode={episode} sortedEpisodes={sortedEpisodes} filteredEpisodes={filteredEpisodes}
        prevEpisode={prevEpisode} nextEpisode={nextEpisode} switchingEpisode={switchingEpisode} epQuery={epQuery}
        setEpQuery={setEpQuery} handleSwitchEpisode={handleSwitchEpisode} requestNav={requestNav} renumbering={renumbering}
        handleRenumber={handleRenumber} hasNumberingGaps={hasNumberingGaps} mainTab={mainTab} setMainTab={setMainTab}
        tabDone={tabDone} agentOpen={agentOpen} setAgentOpen={setAgentOpen} isConfigLocked={isConfigLocked}
        handleUnlockConfig={handleUnlockConfig} handleLockConfig={handleLockConfig}
      />

      {/* ── Body ───────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.div
            key={mainTab}
            variants={panelVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={{ duration: 0.15 }}
            className="flex-1 flex flex-col overflow-hidden"
          >
            {renderMainTab()}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* ── Bottom: 管线进度 + 下一步引导 ──────────────────── */}
      <div className="flex-shrink-0 border-t border-neutral-800/70 bg-neutral-950 px-3 py-2 sm:px-4">
        <div className="flex min-w-0 items-center justify-between gap-2 sm:gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 text-[11px] text-neutral-500">管线进度</span>
            <div className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-neutral-800 sm:w-40">
              <motion.div
                className="h-full bg-lime-300 rounded-full"
                initial={{ width: 0 }}
                animate={{ width: `${pipelineStatus?.progressPercent ?? 0}%` }}
                transition={{ duration: 0.5 }}
              />
            </div>
            <span className="shrink-0 text-[11px] text-neutral-600">
              {pipelineCompletedCount}/{pipelineTotalCount}
            </span>
          </div>
          {nextAction && nextAction.tab !== mainTab && (
            <Button
              size="sm"
              onClick={() => setMainTab(nextAction.tab)}
              className="h-9 max-w-[58vw] shrink-0 gap-1 bg-lime-300 px-4 text-sm font-medium text-neutral-950 hover:bg-lime-200 sm:max-w-none"
            >
              <span className="truncate whitespace-nowrap">下一步：{nextAction.label}</span>
              <ChevronRight className="size-4" />
            </Button>
          )}
        </div>
      </div>

      <ImageCostConfirmDialog />
      <ResultDialog state={resultDialog} onClose={() => setResultDialog(EMPTY_RESULT_DIALOG)} />
      <Dialog open={pendingNav !== null} onOpenChange={open => { if (!open) setPendingNav(null) }}>
        <DialogContent className="sm:max-w-sm"><DialogHeader><DialogTitle>有未保存的修改</DialogTitle><DialogDescription>当前集的剧本或小说内容尚未保存。继续操作将丢失这些修改，可选择先保存。</DialogDescription></DialogHeader>
          <DialogFooter className="gap-2 sm:gap-1"><Button variant="ghost" onClick={() => setPendingNav(null)}>取消</Button><Button variant="outline" onClick={handleDiscardAndContinue}>放弃修改</Button><Button onClick={handleSaveAndContinue} disabled={saving}>{saving && <Loader2 className="size-4 animate-spin" />}保存并继续</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── 从小说分集弹窗（顶栏入口 / 下拉空态入口） ─────────── */}
      {selectedDramaId && (
        <EpisodeSplitDialog
          open={splitOpen}
          onOpenChange={setSplitOpen}
          dramaId={selectedDramaId}
          dramaTitle={currentDrama?.title}
          onDone={handleNovelSplitDone}
        />
      )}
    </div>
  )
}
