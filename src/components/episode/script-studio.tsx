'use client'

import { ScriptStudioContent } from '@/components/episode/script-studio/script-studio-content'
import { ScriptStudioFooter } from '@/components/episode/script-studio/script-studio-footer'
import { ScriptStudioOutline } from '@/components/episode/script-studio/script-studio-outline'
import { useScriptStudio } from '@/components/episode/script-studio/use-script-studio'
import type { ScriptStudioProps } from '@/components/episode/script-studio/types'

export type { ParsedScene, ScriptStudioProps } from '@/components/episode/script-studio/types'
export { parseScenes } from '@/components/episode/script-studio/script-parser'

// ============================================================
// ScriptStudio — 剧本 tab of the episode workspace
// Self-contained dark studio theme (explicit Tailwind classes)
// ============================================================

export function ScriptStudio({
  episode,
  episodeLoading,
  scriptContent,
  onScriptContentChange,
  onSaveDraft,
  onGenerate,
  generating,
  saving,
  rawContent,
  onGoSettings,
  dramaId,
  onNovelSplitDone,
}: ScriptStudioProps) {
  const studio = useScriptStudio({ episode, scriptContent })

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-neutral-950 text-neutral-200">
      {/* ── Main area ─────────────────────────────────────── */}
      <div className="flex min-h-0 min-w-0 flex-1">
        {/* Left: scene outline (desktop only) */}
        <ScriptStudioOutline
          scenes={studio.scenes}
          activeIdx={studio.activeIdx}
          scriptContent={scriptContent}
          handleSceneClick={studio.handleSceneClick}
        />

        {/* Right: script panel */}
        <ScriptStudioContent
          episodeLoading={episodeLoading}
          generating={generating}
          rawContent={rawContent}
          dramaId={dramaId}
          onNovelSplitDone={onNovelSplitDone}
          onGoSettings={onGoSettings}
          onGenerate={onGenerate}
          scriptContent={scriptContent}
          onScriptContentChange={onScriptContentChange}
          hasScript={studio.hasScript}
          mode={studio.mode}
          setMode={studio.setMode}
          duration={studio.duration}
          setDuration={studio.setDuration}
          instruction={studio.instruction}
          setInstruction={studio.setInstruction}
          bodyRef={studio.bodyRef}
          handleBodyScroll={studio.handleBodyScroll}
          readLines={studio.readLines}
          sceneElRefs={studio.sceneElRefs}
        />
      </div>

      {/* ── Footer bar ────────────────────────────────────── */}
      <ScriptStudioFooter
        episode={episode}
        onSaveDraft={onSaveDraft}
        generating={generating}
        saving={saving}
        onGenerate={onGenerate}
        answer={studio.answer}
        copied={studio.copied}
        handleCopyAnswer={studio.handleCopyAnswer}
        setAnswer={studio.setAnswer}
        question={studio.question}
        setQuestion={studio.setQuestion}
        chatting={studio.chatting}
        handleAsk={studio.handleAsk}
        hasScript={studio.hasScript}
        lastDuration={studio.lastDuration}
        setLastDuration={studio.setLastDuration}
      />
    </div>
  )
}
