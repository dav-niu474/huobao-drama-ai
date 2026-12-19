'use client'

import { AudioLines, Clapperboard, Film, Images, LayoutGrid, Loader2, RefreshCw, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { shotTypeLabel } from './helpers'
import { BatchProgressControls } from './batch-progress-controls'
import type { StoryboardPanelProps } from './types'
import { useStoryboardSeko } from './storyboard-seko/use-storyboard-seko'
import { SCROLLBAR_CLS, ShotMedia, StatusDots, cameraLabel, padShotNumber } from './storyboard-seko/shared'
import { ShotDetailDialog } from './storyboard-seko/shot-detail-dialog'
import { ShotReferenceSummary } from './storyboard-seko/shot-asset-picker'

// ── Main panel ──────────────────────────────────────────────────

export function StoryboardSeko({
  storyboards,
  aiLoading,
  isStoryboarding,
  episode,
  generatingShotImg,
  generatingVideo,
  generatingTts,
  generatingAllTts,
  batchProgress,
  uploadingField,
  copiedField,
  handleGenerateStoryboard,
  handleGenerateAllImages,
  handleGenerateAllVideos,
  handleGenerateShotImage,
  handleGenerateVideo,
  handleGenerateTts,
  handleGenerateAllTts,
  handleUpload,
  handleCopy,
  handleUpdateStoryboard,
}: StoryboardPanelProps) {
  const {
    viewMode, setViewMode, selectedId, setSelectedId, characters, scenes, props, selectedSb,
  } = useStoryboardSeko(episode?.dramaId ?? null, storyboards)

  const imgDone = storyboards.filter((s) => s.firstFrameUrl).length
  const vidDone = storyboards.filter((s) => s.videoUrl).length
  const ttsDone = storyboards.filter((s) => s.ttsAudioUrl).length

  const gridBtnCls = (active: boolean) =>
    cn(
      'flex h-7 items-center gap-1 rounded-md px-2.5 text-xs transition-colors',
      active ? 'bg-neutral-800 text-lime-300' : 'text-neutral-500 hover:text-neutral-300'
    )

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-neutral-950 text-neutral-200">
      {/* ── Toolbar ─────────────────────────────────────────── */}
      <div className="sticky top-0 z-20 flex shrink-0 flex-wrap items-center gap-2 border-b border-neutral-800/70 bg-neutral-950/95 px-3 py-2 backdrop-blur">
        {/* Left: title + count + progress chips */}
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold text-neutral-100">分镜</h2>
          <span className="rounded-full border border-neutral-800 bg-neutral-900 px-2 py-0.5 text-[10px] text-lime-300">
            {storyboards.length} 镜头
          </span>
          <span className="rounded-full border border-neutral-800 bg-neutral-900 px-2 py-0.5 text-[10px] text-neutral-500">
            图片 {imgDone}/{storyboards.length}
          </span>
          <span className="rounded-full border border-neutral-800 bg-neutral-900 px-2 py-0.5 text-[10px] text-neutral-500">
            视频 {vidDone}/{storyboards.length}
          </span>
          <span className="rounded-full border border-neutral-800 bg-neutral-900 px-2 py-0.5 text-[10px] text-neutral-500">
            配音 {ttsDone}/{storyboards.length}
          </span>
        </div>

        {/* Right: view switcher + primary actions */}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-neutral-800 bg-neutral-900 p-0.5">
            <button type="button" onClick={() => setViewMode('grid')} className={gridBtnCls(viewMode === 'grid')}>
              <LayoutGrid className="size-3.5" />
              默认视图
            </button>
            <button
              type="button"
              onClick={() => setViewMode('strip')}
              className={gridBtnCls(viewMode === 'strip')}
            >
              <Clapperboard className="size-3.5" />
              故事版视图
            </button>
          </div>

          <Button
            size="sm"
            variant={storyboards.length > 0 ? 'outline' : 'default'}
            onClick={() => void handleGenerateStoryboard()}
            disabled={isStoryboarding}
            className={cn(
              'font-medium',
              storyboards.length > 0
                ? 'border-neutral-700 bg-transparent text-neutral-300 hover:bg-neutral-800 hover:text-neutral-100'
                : 'bg-lime-300 text-neutral-950 hover:bg-lime-200'
            )}
          >
            {isStoryboarding ? (
              <Loader2 className="size-4 animate-spin" />
            ) : storyboards.length > 0 ? (
              <RefreshCw className="size-3.5" />
            ) : (
              <Sparkles className="size-4" />
            )}
            {isStoryboarding ? '生成中' : storyboards.length > 0 ? '重新生成分镜' : '生成分镜'}
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => void handleGenerateAllImages()}
            disabled={storyboards.length === 0}
            className="border-neutral-700 bg-transparent text-neutral-300 hover:bg-neutral-800 hover:text-neutral-100"
          >
            {aiLoading && batchProgress ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Images className="size-3.5" />
            )}
            生成全部图片
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => void handleGenerateAllVideos()}
            disabled={storyboards.length === 0}
            className="hidden border-neutral-700 bg-transparent text-neutral-300 hover:bg-neutral-800 hover:text-neutral-100 md:inline-flex"
          >
            <Film className="size-3.5" />
            生成全部视频
          </Button>

          {handleGenerateAllTts && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void handleGenerateAllTts()}
              disabled={storyboards.length === 0 || !!generatingAllTts}
              className="hidden border-neutral-700 bg-transparent text-neutral-300 hover:bg-neutral-800 hover:text-neutral-100 md:inline-flex"
            >
              {generatingAllTts ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <AudioLines className="size-3.5" />
              )}
              生成全部配音
            </Button>
          )}

          {/* 批量进度：失败计数 + 取消 */}
          {batchProgress?.onCancel && (
            <div className="flex items-center gap-2 rounded-lg border border-neutral-800 bg-neutral-900 px-2.5 py-1">
              <span className="text-[11px] text-neutral-400">
                {batchProgress.message}
              </span>
              <BatchProgressControls progress={batchProgress} />
            </div>
          )}
        </div>
      </div>

      {/* ── Body ────────────────────────────────────────────── */}
      <div
        className={cn(
          'min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-3',
          SCROLLBAR_CLS
        )}
      >
        {storyboards.length === 0 ? (
          isStoryboarding ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 p-6">
              <Loader2 className="size-6 animate-spin text-lime-300" />
              <p className="text-xs text-neutral-400">AI 正在拆解分镜…</p>
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
              <div className="flex size-16 items-center justify-center rounded-full border border-lime-300/20 bg-lime-300/10">
                <Film className="size-7 text-lime-300" />
              </div>
              <h3 className="text-sm font-semibold text-neutral-100">还没有分镜</h3>
              <p className="max-w-xs text-xs leading-5 text-neutral-500">
                AI 将根据本集剧本自动拆解镜头：景别、运镜、画面与台词提示词一步到位
              </p>
              <Button
                onClick={() => void handleGenerateStoryboard()}
                disabled={isStoryboarding}
                className="mt-1 bg-lime-300 font-medium text-neutral-950 hover:bg-lime-200"
              >
                <Sparkles className="size-4" />
                生成分镜
              </Button>
            </div>
          )
        ) : viewMode === 'grid' ? (
          /* ── 默认视图（card grid） ── */
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {storyboards.map((sb) => {
              const overlay =
                generatingShotImg === sb.id
                  ? '生成图片中'
                  : generatingVideo === sb.id
                    ? '生成视频中'
                    : generatingTts === sb.id
                      ? '生成配音中'
                      : null
              return (
                <div
                  key={sb.id}
                  onClick={() => setSelectedId(sb.id)}
                  className="group cursor-pointer overflow-hidden rounded-xl border border-neutral-800/80 bg-neutral-900/50 transition hover:border-neutral-600"
                >
                  <div className="relative aspect-video bg-neutral-800">
                    <ShotMedia sb={sb} overlay={overlay} />
                  </div>
                  <div className="p-2.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold text-lime-300">
                        #{padShotNumber(sb.shotNumber)}
                      </span>
                      <h4 className="min-w-0 flex-1 truncate text-xs font-medium text-neutral-200">
                        {sb.title || `镜头 ${sb.shotNumber}`}
                      </h4>
                    </div>
                    <p className="mt-1 truncate text-[10px] text-neutral-500">
                      {[
                        shotTypeLabel(sb.shotType),
                        sb.cameraMovement ? cameraLabel(sb.cameraMovement) : '',
                        `${sb.duration}s`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {sb.dialogue && (
                      <p className="mt-1 truncate text-[10px] text-neutral-400">
                        {sb.dialogueChar && (
                          <span className="font-bold text-neutral-300">{sb.dialogueChar}：</span>
                        )}
                        {sb.dialogue}
                      </p>
                    )}
                    <ShotReferenceSummary sb={sb} characters={characters} scenes={scenes} props={props} />
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          /* ── 故事版视图（comic strip） ── */
          <div className="mx-auto max-w-5xl space-y-2">
            {storyboards.map((sb) => {
              const overlay =
                generatingShotImg === sb.id
                  ? '生成图片中'
                  : generatingVideo === sb.id
                    ? '生成视频中'
                    : generatingTts === sb.id
                      ? '生成配音中'
                      : null
              const summary = sb.description || sb.action || sb.imagePrompt || '暂无画面描述'
              return (
                <div
                  key={sb.id}
                  onClick={() => setSelectedId(sb.id)}
                  className="flex cursor-pointer gap-3 rounded-md border border-neutral-800/80 bg-neutral-900/40 p-2 transition hover:border-neutral-600"
                >
                  {/* Left media */}
                  <div className="relative aspect-video w-40 shrink-0 overflow-hidden rounded-lg bg-neutral-800 sm:w-48">
                    <ShotMedia sb={sb} overlay={overlay} />
                  </div>
                  {/* Right content */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="truncate text-xs font-semibold text-neutral-200">
                        #{padShotNumber(sb.shotNumber)} {sb.title || `镜头 ${sb.shotNumber}`}
                      </h4>
                      <span className="shrink-0 whitespace-nowrap text-[10px] text-neutral-500">
                        {[
                          shotTypeLabel(sb.shotType),
                          sb.cameraMovement ? cameraLabel(sb.cameraMovement) : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-neutral-400">{summary}</p>
                    {sb.dialogue && (
                      <p className="mt-1.5 line-clamp-2 border-l-2 border-lime-300/50 pl-2 text-xs text-neutral-300">
                        「{sb.dialogueChar || '旁白'}：{sb.dialogue}」
                      </p>
                    )}
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <StatusDots sb={sb} />
                      <span className="text-[10px] text-neutral-500">{sb.duration}s</span>
                    </div>
                    <ShotReferenceSummary sb={sb} characters={characters} scenes={scenes} props={props} />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* ── Detail dialog ───────────────────────────────────── */}
      <ShotDetailDialog
        sb={selectedSb}
        characters={characters}
        scenes={scenes}
        props={props}
        copiedField={copiedField}
        uploadingField={uploadingField}
        generatingShotImg={generatingShotImg}
        generatingVideo={generatingVideo}
        generatingTts={generatingTts}
        onClose={() => setSelectedId(null)}
        onGenerateImage={handleGenerateShotImage}
        onGenerateVideo={handleGenerateVideo}
        onGenerateTts={handleGenerateTts}
        onUpload={handleUpload}
        onCopy={handleCopy}
        onUpdate={handleUpdateStoryboard}
      />
    </div>
  )
}
