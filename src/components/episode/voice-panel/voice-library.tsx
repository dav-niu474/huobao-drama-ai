import { motion } from 'framer-motion'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Loader2, Pause, Play, Search, Volume2,
} from 'lucide-react'
import type { VoicePanelState } from './use-voice-panel'
import { genderIcon, itemVariants, languageLabel, listVariants } from './voice-utils'

export function VoiceLibrary({ state }: { state: VoicePanelState }) {
  const {
    activeProvider, assignedVoiceIds, filteredVoices, handlePreviewVoice,
    isVoiceSampleAvailable, playingVoiceId, previewLoading, setVoiceFilter,
    setVoiceSearch, voiceFilter, voicePreviewUrls, voiceSearch, voices,
    voicesLoading,
  } = state

  return (
    <>
          {/* ══════════════════════════════════════════════════════
              Voice Library Section — REDESIGNED
              ══════════════════════════════════════════════════════ */}
          <div className="rounded-xl border border-border/60 bg-card/50 overflow-hidden">
            {/* Library header */}
            <div className="px-4 pt-4 pb-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="size-7 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Volume2 className="size-3.5 text-primary" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold leading-tight">
                      音色库
                    </h3>
                    {activeProvider && (
                      <p className="text-[10px] text-muted-foreground leading-tight mt-0.5">
                        TTS 引擎: {activeProvider}
                      </p>
                    )}
                  </div>
                  <Badge variant="secondary" className="text-[10px] ml-1">
                    {filteredVoices.length}
                    {voiceFilter !== 'all' || voiceSearch
                      ? ` / ${voices.length}`
                      : ''}
                  </Badge>
                </div>
              </div>

              {/* Search + filter row */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                  <Input
                    value={voiceSearch}
                    onChange={(e) => setVoiceSearch(e.target.value)}
                    placeholder="搜索音色名称或描述…"
                    className="h-7 pl-8 text-xs rounded-lg bg-background/80"
                  />
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {(['all', 'male', 'female'] as const).map((f) => (
                    <Button
                      key={f}
                      size="sm"
                      variant={voiceFilter === f ? 'default' : 'outline'}
                      className="text-[10px] h-7 px-2.5 rounded-lg"
                      onClick={() => setVoiceFilter(f)}
                    >
                      {f === 'all' ? '全部' : f === 'male' ? '♂ 男' : '♀ 女'}
                    </Button>
                  ))}
                </div>
              </div>
            </div>

            {/* Voice card grid */}
            <div className="px-4 pb-4">
              {voicesLoading ? (
                <div className="flex items-center justify-center py-10 gap-2">
                  <Loader2 className="size-4 animate-spin text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">
                    加载音色库…
                  </span>
                </div>
              ) : filteredVoices.length > 0 ? (
                <motion.div
                  className="grid grid-cols-2 xl:grid-cols-3 gap-2"
                  variants={listVariants}
                  initial="hidden"
                  animate="visible"
                >
                  {filteredVoices.map((voice) => {
                    const isAssigned = assignedVoiceIds.has(voice.id)
                    const isPlaying = playingVoiceId === voice.id
                    const isLoadingPreview = previewLoading === voice.id
                    const hasCachedPreview = !!voicePreviewUrls[voice.id] || isVoiceSampleAvailable(voice.id)

                    return (
                      <motion.div
                        key={`${voice.provider}-${voice.id}`}
                        variants={itemVariants}
                        layout
                      >
                        <div
                          className={`
                            group relative flex flex-col gap-1.5 p-3 rounded-lg border cursor-default
                            transition-all duration-200
                            ${
                              isAssigned
                                ? 'border-primary/40 bg-primary/5 ring-1 ring-primary/20'
                                : 'border-border/40 bg-background/60 hover:border-border/80 hover:bg-background/90 hover:shadow-sm'
                            }
                          `}
                        >
                          {/* Top row: name + badges */}
                          <div className="flex items-start justify-between gap-1.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-medium text-xs leading-tight truncate">
                                {voice.name}
                              </span>
                              {voice.gender && genderIcon(voice.gender)}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {voice.language && (
                                <Badge
                                  variant="outline"
                                  className="text-[9px] px-1 py-0 h-4 font-mono"
                                >
                                  {languageLabel(voice.language)}
                                </Badge>
                              )}
                              {isAssigned && (
                                <Badge className="text-[8px] px-1 py-0 h-4 bg-primary text-primary-foreground">
                                  已选
                                </Badge>
                              )}
                            </div>
                          </div>

                          {/* Description */}
                          {voice.description && (
                            <p className="text-[10px] text-muted-foreground leading-snug line-clamp-2">
                              {voice.description}
                            </p>
                          )}

                          {/* Bottom row: provider + preview */}
                          <div className="flex items-center justify-between mt-0.5">
                            <span className="text-[9px] text-muted-foreground/70 font-mono truncate">
                              {voice.provider}
                            </span>
                            <Button
                              size="sm"
                              variant="ghost"
                              className={`
                                size-6 p-0 rounded-md transition-all
                                ${
                                  isPlaying
                                    ? 'text-primary bg-primary/10'
                                    : hasCachedPreview
                                    ? 'text-muted-foreground hover:text-primary hover:bg-primary/10'
                                    : 'text-muted-foreground/50 hover:text-muted-foreground hover:bg-muted/60'
                                }
                              `}
                              onClick={() => handlePreviewVoice(voice.id)}
                              disabled={isLoadingPreview}
                              title={hasCachedPreview ? '播放试听' : '生成试听'}
                            >
                              {isLoadingPreview ? (
                                <Loader2 className="size-3 animate-spin" />
                              ) : isPlaying ? (
                                <Pause className="size-3" />
                              ) : (
                                <Play className="size-3" />
                              )}
                            </Button>
                          </div>

                          {/* Playing pulse indicator */}
                          {isPlaying && (
                            <div className="absolute top-2 right-2">
                              <span className="flex size-2">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
                                <span className="relative inline-flex rounded-full size-2 bg-primary" />
                              </span>
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )
                  })}
                </motion.div>
              ) : (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <Volume2 className="size-6 text-muted-foreground/40 mb-2" />
                  <p className="text-xs text-muted-foreground">
                    {voiceSearch
                      ? '未找到匹配的音色'
                      : '暂无可用音色，请先在设置中配置TTS服务'}
                  </p>
                </div>
              )}
            </div>
          </div>

    </>
  )
}
