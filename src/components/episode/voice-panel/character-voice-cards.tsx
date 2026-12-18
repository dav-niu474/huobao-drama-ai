import { AnimatePresence, motion } from 'framer-motion'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  ChevronDown, ChevronUp, Loader2, Mic, UserCircle, Volume2,
} from 'lucide-react'
import type { VoicePanelProps } from '../types'
import type { VoicePanelState } from './use-voice-panel'
import { genderIcon, itemVariants, languageLabel, listVariants } from './voice-utils'

type CharacterVoiceCardsProps = Pick<
  VoicePanelProps,
  'characters' | 'voiceSamples' | 'generatingSample' | 'handleGenerateVoiceSample' | 'handleAssignVoice'
> & { state: VoicePanelState }

export function CharacterVoiceCards({
  characters,
  voiceSamples,
  generatingSample,
  handleGenerateVoiceSample,
  handleAssignVoice,
  state,
}: CharacterVoiceCardsProps) {
  const { expandedChar, getRecommendedVoices, setExpandedChar, voices } = state

  return (
    <>
          {/* ══════════════════════════════════════════════════════
              Character Voice Assignment Cards — REDESIGNED
              ══════════════════════════════════════════════════════ */}
          <div className="space-y-2.5">
            {characters.map((char) => {
              const isExpanded = expandedChar === char.id
              const recommended = getRecommendedVoices(char.gender)
              const assignedVoice = voices.find((v) => v.id === char.voiceId)
              const hasAssignedVoice = !!char.voiceId
              const hasSampleAudio = !!(char.voiceId && voiceSamples[char.id])

              return (
                <motion.div
                  key={char.id}
                  layout
                  transition={{ layout: { duration: 0.2 } }}
                >
                  <Card
                    className={`
                      border transition-colors duration-200
                      ${
                        hasAssignedVoice
                          ? 'border-green-500/30 dark:border-green-500/20'
                          : 'border-amber-500/30 dark:border-amber-500/20'
                      }
                    `}
                  >
                    <CardContent className="p-3.5">
                      <div className="flex items-start gap-3">
                        {/* Character avatar */}
                        <div
                          className={`
                            size-10 rounded-full flex items-center justify-center overflow-hidden shrink-0
                            ${
                              hasAssignedVoice
                                ? 'bg-green-500/10 ring-1 ring-green-500/20'
                                : 'bg-amber-500/10 ring-1 ring-amber-500/20'
                            }
                          `}
                        >
                          {char.imageUrl ? (
                            <img
                              src={char.imageUrl}
                              alt={char.name}
                              className="size-full object-cover"
                            />
                          ) : (
                            <UserCircle
                              className={`size-6 ${
                                hasAssignedVoice
                                  ? 'text-green-600/60'
                                  : 'text-amber-600/60'
                              }`}
                            />
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          {/* Name row */}
                          <div className="flex items-center gap-1.5 mb-1">
                            <span className="font-medium text-sm">
                              {char.name}
                            </span>
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1 py-0"
                            >
                              {char.gender === 'male'
                                ? '♂ 男'
                                : char.gender === 'female'
                                ? '♀ 女'
                                : '未知'}
                            </Badge>
                            {char.role && (
                              <Badge
                                variant="outline"
                                className="text-[10px] px-1 py-0"
                              >
                                {char.role === 'protagonist'
                                  ? '主角'
                                  : char.role === 'antagonist'
                                  ? '反派'
                                  : char.role === 'supporting'
                                  ? '配角'
                                  : '龙套'}
                              </Badge>
                            )}
                          </div>

                          {/* Voice style description */}
                          {char.voiceStyle && (
                            <p className="text-[10px] text-muted-foreground mb-1.5 truncate">
                              声音特征: {char.voiceStyle}
                            </p>
                          )}

                          {/* Current voice assignment */}
                          <div className="flex items-center gap-2 mb-2">
                            {hasAssignedVoice ? (
                              <div className="flex items-center gap-1.5 flex-1 min-w-0">
                                <div className="flex items-center gap-1.5 text-xs text-green-700 dark:text-green-400 bg-green-50 dark:bg-green-950/30 px-2 py-0.5 rounded-md">
                                  <Mic className="size-3 shrink-0" />
                                  <span className="font-medium truncate">
                                    {assignedVoice?.name || char.voiceId}
                                  </span>
                                </div>
                                {/* 试听 button */}
                                {hasSampleAudio && (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="size-6 p-0 shrink-0 text-green-600 hover:text-green-700 hover:bg-green-50 dark:hover:bg-green-950/30"
                                    onClick={() => {
                                      const audio = new Audio(
                                        voiceSamples[char.id]
                                      )
                                      audio.play()
                                    }}
                                    title="试听已选音色"
                                  >
                                    <Volume2 className="size-3" />
                                  </Button>
                                )}
                                {!hasSampleAudio && char.voiceId && (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="size-6 p-0 shrink-0 text-muted-foreground hover:text-primary"
                                    disabled={generatingSample === char.id}
                                    onClick={() => {
                                      if (char.voiceId) {
                                        handleGenerateVoiceSample(
                                          char.id,
                                          char.voiceId
                                        )
                                      }
                                    }}
                                    title="生成试听"
                                  >
                                    {generatingSample === char.id ? (
                                      <Loader2 className="size-3 animate-spin" />
                                    ) : (
                                      <Volume2 className="size-3" />
                                    )}
                                  </Button>
                                )}
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
                                <Mic className="size-3" />
                                <span>未分配</span>
                              </div>
                            )}
                          </div>

                          {/* Toggle manual assign */}
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-[10px] h-6 px-2 w-full rounded-md"
                            onClick={() =>
                              setExpandedChar(isExpanded ? null : char.id)
                            }
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp className="size-3" /> 收起音色选择
                              </>
                            ) : (
                              <>
                                <ChevronDown className="size-3" /> 手动选择音色
                              </>
                            )}
                          </Button>

                          {/* ── Expanded voice selection — card grid ── */}
                          <AnimatePresence>
                            {isExpanded && (
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: 'auto' }}
                                exit={{ opacity: 0, height: 0 }}
                                transition={{ duration: 0.2 }}
                                className="overflow-hidden"
                              >
                                <div className="mt-3 pt-3 border-t border-border/40">
                                  {recommended.length > 0 ? (
                                    <motion.div
                                      className="grid grid-cols-2 gap-1.5 max-h-[260px] overflow-y-auto pr-1"
                                      variants={listVariants}
                                      initial="hidden"
                                      animate="visible"
                                    >
                                      {recommended.map((voice) => {
                                        const isSelected =
                                          char.voiceId === voice.id
                                        return (
                                          <motion.div
                                            key={`${voice.provider}-${voice.id}`}
                                            variants={itemVariants}
                                          >
                                            <div
                                              className={`
                                                flex flex-col gap-1 p-2 rounded-md text-xs cursor-pointer
                                                transition-all duration-150 border
                                                ${
                                                  isSelected
                                                    ? 'bg-primary/10 border-primary/30 ring-1 ring-primary/20'
                                                    : 'bg-background/50 border-transparent hover:bg-muted/60 hover:border-border/40'
                                                }
                                              `}
                                              onClick={() => {
                                                if (!isSelected) {
                                                  handleAssignVoice(
                                                    char.id,
                                                    voice.id
                                                  )
                                                }
                                              }}
                                            >
                                              {/* Name + gender + language */}
                                              <div className="flex items-center gap-1 min-w-0">
                                                {isSelected ? (
                                                  <Mic className="size-3 text-primary shrink-0" />
                                                ) : (
                                                  <Mic className="size-3 text-muted-foreground shrink-0" />
                                                )}
                                                <span className="font-medium truncate">
                                                  {voice.name}
                                                </span>
                                                {voice.gender &&
                                                  genderIcon(voice.gender)}
                                                {voice.language && (
                                                  <Badge
                                                    variant="outline"
                                                    className="text-[8px] px-0.5 py-0 h-3.5 font-mono shrink-0"
                                                  >
                                                    {languageLabel(
                                                      voice.language
                                                    )}
                                                  </Badge>
                                                )}
                                              </div>

                                              {/* Description + preview */}
                                              <div className="flex items-center justify-between gap-1">
                                                {voice.description ? (
                                                  <span className="text-[9px] text-muted-foreground truncate">
                                                    {voice.description}
                                                  </span>
                                                ) : (
                                                  <span className="text-[9px] text-muted-foreground/50">
                                                    {voice.provider}
                                                  </span>
                                                )}
                                                <Button
                                                  size="sm"
                                                  variant="ghost"
                                                  className="size-4 p-0 shrink-0 text-muted-foreground hover:text-primary"
                                                  onClick={(e) => {
                                                    e.stopPropagation()
                                                    handleGenerateVoiceSample(
                                                      char.id,
                                                      voice.id
                                                    )
                                                  }}
                                                  disabled={
                                                    generatingSample ===
                                                    char.id
                                                  }
                                                  title="试听"
                                                >
                                                  {generatingSample ===
                                                  char.id ? (
                                                    <Loader2 className="size-2.5 animate-spin" />
                                                  ) : (
                                                    <Volume2 className="size-2.5" />
                                                  )}
                                                </Button>
                                              </div>
                                            </div>
                                          </motion.div>
                                        )
                                      })}
                                    </motion.div>
                                  ) : (
                                    <div className="flex flex-col items-center py-4 text-center">
                                      <Mic className="size-4 text-muted-foreground/30 mb-1" />
                                      <p className="text-[10px] text-muted-foreground">
                                        暂无匹配音色
                                      </p>
                                    </div>
                                  )}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              )
            })}
          </div>

          {characters.length === 0 && (
            <div className="text-center py-8 text-muted-foreground text-sm">
              暂无角色数据，请先完成角色提取
            </div>
          )}

    </>
  )
}
