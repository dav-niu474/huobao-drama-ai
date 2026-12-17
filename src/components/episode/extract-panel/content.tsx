'use client'
import { motion } from 'framer-motion'
import { Sparkles, Users, RefreshCw, MapPin, UserCircle, Clock, Copy, Check, Info, Package, BookmarkPlus, Loader2, Lock, Unlock, Eye, Download, Globe } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { AgentExecutionPanel, type AgentLogEntry } from '@/components/agent-execution-panel'
import { statusBadge } from '../helpers'
import { InlineField, roleLabel, genderLabel } from './fields'
import { useExtractPanelActions } from './use-extract-panel-actions'
import type { ExtractPanelProps } from '../types'
type ContentProps = ExtractPanelProps & ReturnType<typeof useExtractPanelActions>
export function ExtractPanelContent({ characters, scenes, props, aiLoading, isExtracting, episode, agentExec, copiedField, handleExtract, handleCopy, onUpdateCharacter, onUpdateScene, onUpdateProp, globalAssetsImported, importingAssets, onReimportGlobalAssets, savingToLibrary, lockingStyle, extractingAssets, handleAiExtractAssets, handleSaveToLibrary, handleToggleCharacterStyleLock, handleToggleSceneStyleLock }: ContentProps) {
  return (
    <div className="flex h-full min-w-0 flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-border/50">
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono text-primary/80">03</span>
          <h2 className="text-sm font-semibold">提取角色与场景</h2>
          {episode?.extractStatus && statusBadge(episode.extractStatus)}
          {/* PR-F: Global assets imported badge */}
          {globalAssetsImported && (
            <Badge variant="secondary" className="text-[10px] gap-1 bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
              <Globe className="size-3" />
              使用全局素材
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          {/* PR-F: Re-import Global Assets button */}
          {onReimportGlobalAssets && (
            <Button
              size="sm"
              variant="outline"
              onClick={onReimportGlobalAssets}
              disabled={importingAssets}
              className="text-primary border-primary/30 hover:bg-primary/5"
            >
              {importingAssets ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}
              重新导入全局
            </Button>
          )}
          {/* AI 智能提取 — direct asset_extractor call (faster, no agent UI) */}
          <Button
            size="sm"
            variant="outline"
            onClick={handleAiExtractAssets}
            disabled={aiLoading || isExtracting || extractingAssets || !episode?.scriptContent}
            className="gap-1.5 text-primary border-primary/30 hover:bg-primary/5"
          >
            {extractingAssets ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
            AI 智能提取
          </Button>
          {/* PR-F: Supplement with AI button */}
          {globalAssetsImported && (
            <Button
              size="sm"
              variant="outline"
              onClick={handleExtract}
              disabled={aiLoading || isExtracting}
              className="text-amber-600 border-amber-300 hover:bg-amber-50 dark:text-amber-400 dark:border-amber-700 dark:hover:bg-amber-950/30"
            >
              <RefreshCw className="size-3.5" />
              AI补充提取
            </Button>
          )}
          {!globalAssetsImported && (
            <Button
              size="sm"
              variant="outline"
              onClick={handleExtract}
              disabled={aiLoading || isExtracting}
            >
              <RefreshCw className="size-3.5" />
              重新提取
            </Button>
          )}
        </div>
      </div>

      {/* Results */}
      <ScrollArea className="min-h-0 min-w-0 flex-1">
        <div className="min-w-0 grid grid-cols-1 gap-3 p-4 lg:grid-cols-3">
          {/* ── Characters column ────────────────────────── */}
          <div>
            <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
              <UserCircle className="size-4 text-primary" />
              角色列表
              <Badge variant="secondary" className="text-[10px]">
                {characters.length}
              </Badge>
            </h3>
            <div className="space-y-2.5">
              {characters.map((char) => (
                <Card key={char.id} className="border-border/50 py-0 gap-0">
                  <CardContent className="p-3">
                    <div className="flex flex-col gap-2.5">
                      {/* Name + badges + style lock row */}
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm">{char.name}</span>
                        <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                          {roleLabel(char.role)}
                        </Badge>
                        {char.gender && (
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                            {genderLabel(char.gender)}
                          </Badge>
                        )}
                        {/* Style Lock Button */}
                        <Button
                          size="sm"
                          variant={char.styleLock ? 'default' : 'ghost'}
                          className={`size-6 p-0 ${char.styleLock ? 'bg-amber-500 hover:bg-amber-600 text-white' : 'text-muted-foreground hover:text-amber-500'}`}
                          disabled={lockingStyle === char.id}
                          onClick={() => handleToggleCharacterStyleLock(char)}
                          title={char.styleLock ? '解锁风格 — 角色形象将不再强制一致' : '锁定风格 — 后续生成将保持角色形象一致'}
                        >
                          {lockingStyle === char.id ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : char.styleLock ? (
                            <Lock className="size-3" />
                          ) : (
                            <Unlock className="size-3" />
                          )}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="size-6 p-0 ml-auto text-muted-foreground hover:text-primary"
                          disabled={savingToLibrary === `character-${char.id}`}
                          onClick={() => handleSaveToLibrary('character', char.id, char.name)}
                          title="保存到资产库"
                        >
                          {savingToLibrary === `character-${char.id}` ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : (
                            <BookmarkPlus className="size-3" />
                          )}
                        </Button>
                      </div>

                      {/* Visual fingerprint summary when locked */}
                      {char.styleLock && char.visualFingerprint && (() => {
                        try {
                          const fp = typeof char.visualFingerprint === 'string' ? JSON.parse(char.visualFingerprint) : char.visualFingerprint
                          if (fp && Object.keys(fp).length > 0) {
                            return (
                              <div className="rounded-md bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-800/40 px-2.5 py-1.5">
                                <div className="flex items-center gap-1 mb-0.5">
                                  <Eye className="size-3 text-amber-600 dark:text-amber-400" />
                                  <span className="text-[10px] font-medium text-amber-700 dark:text-amber-300 uppercase tracking-wide">
                                    视觉指纹
                                  </span>
                                </div>
                                <p className="text-[10px] text-amber-800/80 dark:text-amber-400/70 leading-relaxed">
                                  {fp.overall || [fp.hair, fp.eyes, fp.face, fp.clothing].filter(Boolean).join(' · ')}
                                </p>
                              </div>
                            )
                          }
                        } catch {}
                        return null
                      })()}

                      {/* Appearance — with copy button prominently visible */}
                      {char.appearance && (
                        <div className="rounded-md bg-muted/40 px-3 py-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1 min-w-0">
                              <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide block mb-0.5">
                                外貌描述
                              </span>
                              <p className="text-xs text-foreground leading-relaxed">
                                {char.appearance}
                              </p>
                            </div>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="size-7 p-0 flex-shrink-0"
                              onClick={() => handleCopy(char.appearance, `char-appearance-${char.id}`)}
                            >
                              {copiedField === `char-appearance-${char.id}` ? (
                                <Check className="size-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="size-3.5 text-muted-foreground" />
                              )}
                            </Button>
                          </div>
                        </div>
                      )}

                      {/* Personality */}
                      <InlineField
                        label="性格"
                        value={char.personality}
                        fieldId={`char-personality-${char.id}`}
                        charId={char.id}
                        copiedField={copiedField}
                        handleCopy={handleCopy}
                        onUpdate={onUpdateCharacter}
                        multiline
                      />

                      {/* Image Prompt — 形象设计描述提示词 */}
                      {char.imagePrompt ? (
                        <div className="rounded-md bg-primary/5 border border-primary/10 px-3 py-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1 min-w-0">
                              <span className="text-[10px] font-medium text-primary/70 uppercase tracking-wide block mb-0.5">
                                形象提示词
                              </span>
                              <p className="text-xs text-foreground leading-relaxed">
                                {char.imagePrompt}
                              </p>
                            </div>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="size-7 p-0 flex-shrink-0"
                              onClick={() => handleCopy(char.imagePrompt!, `char-imagePrompt-${char.id}`)}
                            >
                              {copiedField === `char-imagePrompt-${char.id}` ? (
                                <Check className="size-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="size-3.5 text-muted-foreground" />
                              )}
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <InlineField
                          label="形象提示词"
                          value=""
                          fieldId={`char-imagePrompt-${char.id}`}
                          charId={char.id}
                          copiedField={copiedField}
                          handleCopy={handleCopy}
                          onUpdate={onUpdateCharacter}
                          multiline
                        />
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
              {characters.length === 0 && (
                <p className="text-xs text-muted-foreground py-4 text-center">暂无角色</p>
              )}
            </div>
          </div>

          {/* ── Scenes column ────────────────────────────── */}
          <div>
            <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
              <MapPin className="size-4 text-primary" />
              场景列表
              <Badge variant="secondary" className="text-[10px]">
                {scenes.length}
              </Badge>
            </h3>
            <div className="space-y-2.5">
              {scenes.map((scene) => (
                <Card key={scene.id} className="border-border/50 py-0 gap-0">
                  <CardContent className="p-3">
                    <div className="flex flex-col gap-2.5">
                      {/* Location + timeOfDay + style lock row */}
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm">{scene.location}</span>
                        {scene.timeOfDay && (
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                            <Clock className="size-2.5 mr-1" />
                            {scene.timeOfDay}
                          </Badge>
                        )}
                        {/* Style Lock Button */}
                        <Button
                          size="sm"
                          variant={scene.styleLock ? 'default' : 'ghost'}
                          className={`size-6 p-0 ${scene.styleLock ? 'bg-amber-500 hover:bg-amber-600 text-white' : 'text-muted-foreground hover:text-amber-500'}`}
                          disabled={lockingStyle === scene.id}
                          onClick={() => handleToggleSceneStyleLock(scene)}
                          title={scene.styleLock ? '解锁场景风格 — 场景将不再强制一致' : '锁定场景风格 — 后续生成将保持场景风格一致'}
                        >
                          {lockingStyle === scene.id ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : scene.styleLock ? (
                            <Lock className="size-3" />
                          ) : (
                            <Unlock className="size-3" />
                          )}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="size-6 p-0 ml-auto text-muted-foreground hover:text-primary"
                          disabled={savingToLibrary === `scene-${scene.id}`}
                          onClick={() => handleSaveToLibrary('scene', scene.id, scene.location)}
                          title="保存到资产库"
                        >
                          {savingToLibrary === `scene-${scene.id}` ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : (
                            <BookmarkPlus className="size-3" />
                          )}
                        </Button>
                      </div>

                      {/* Description */}
                      <InlineField
                        label="描述"
                        value={scene.description}
                        fieldId={`scene-description-${scene.id}`}
                        sceneId={scene.id}
                        copiedField={copiedField}
                        handleCopy={handleCopy}
                        onUpdate={onUpdateScene}
                        multiline
                      />

                      {/* Prompt — with copy button prominently visible */}
                      {scene.prompt && (
                        <div className="rounded-md bg-muted/40 px-3 py-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1 min-w-0">
                              <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide block mb-0.5">
                                场景提示词
                              </span>
                              <p className="text-xs text-foreground leading-relaxed">
                                {scene.prompt}
                              </p>
                            </div>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="size-7 p-0 flex-shrink-0"
                              onClick={() => handleCopy(scene.prompt, `scene-prompt-${scene.id}`)}
                            >
                              {copiedField === `scene-prompt-${scene.id}` ? (
                                <Check className="size-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="size-3.5 text-muted-foreground" />
                              )}
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
              {scenes.length === 0 && (
                <p className="text-xs text-muted-foreground py-4 text-center">暂无场景</p>
              )}
            </div>
          </div>

          {/* ── Props column ────────────────────────────── */}
          <div>
            <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
              <Package className="size-4 text-primary" />
              道具列表
              <Badge variant="secondary" className="text-[10px]">
                {props.length}
              </Badge>
            </h3>
            <div className="space-y-2.5">
              {props.map((prop) => (
                <Card key={prop.id} className="border-border/50 py-0 gap-0">
                  <CardContent className="p-3">
                    <div className="flex flex-col gap-2.5">
                      {/* Name + category row */}
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm">{prop.name}</span>
                        {prop.category && prop.category !== 'other' && (
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                            {prop.category}
                          </Badge>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="size-6 p-0 ml-auto text-muted-foreground hover:text-primary"
                          disabled={savingToLibrary === `prop-${prop.id}`}
                          onClick={() => handleSaveToLibrary('prop', prop.id, prop.name)}
                          title="保存到资产库"
                        >
                          {savingToLibrary === `prop-${prop.id}` ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : (
                            <BookmarkPlus className="size-3" />
                          )}
                        </Button>
                      </div>

                      {/* Description */}
                      <InlineField
                        label="描述"
                        value={prop.description}
                        fieldId={`prop-description-${prop.id}`}
                        charId={prop.id}
                        copiedField={copiedField}
                        handleCopy={handleCopy}
                        onUpdate={onUpdateProp}
                        multiline
                      />

                      {/* Image Prompt — with copy button */}
                      {prop.imagePrompt && (
                        <div className="rounded-md bg-primary/5 border border-primary/10 px-3 py-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1 min-w-0">
                              <span className="text-[10px] font-medium text-primary/70 uppercase tracking-wide block mb-0.5">
                                道具提示词
                              </span>
                              <p className="text-xs text-foreground leading-relaxed">
                                {prop.imagePrompt}
                              </p>
                            </div>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="size-7 p-0 flex-shrink-0"
                              onClick={() => handleCopy(prop.imagePrompt!, `prop-imagePrompt-${prop.id}`)}
                            >
                              {copiedField === `prop-imagePrompt-${prop.id}` ? (
                                <Check className="size-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="size-3.5 text-muted-foreground" />
                              )}
                            </Button>
                          </div>
                        </div>
                      )}

                      {/* Prop Image */}
                      {prop.imageUrl && (
                        <div className="rounded-md overflow-hidden border border-border/50">
                          <img
                            src={prop.imageUrl}
                            alt={prop.name}
                            className="w-full h-24 object-cover"
                          />
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
              {props.length === 0 && (
                <p className="text-xs text-muted-foreground py-4 text-center">暂无道具</p>
              )}
            </div>
          </div>
        </div>

        {/* ── Hint section at bottom ──────────────────────── */}
        <div className="px-6 pb-6">
          <div className="rounded-lg border border-amber-200/60 bg-amber-50/50 dark:bg-amber-950/20 dark:border-amber-800/40 px-4 py-3">
            <div className="flex items-start gap-2.5">
              <Info className="size-4 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-medium text-amber-800 dark:text-amber-300 mb-1">
                  角色描述可复制用于AI生图
                </p>
                <p className="text-xs text-amber-700/80 dark:text-amber-400/70 leading-relaxed">
                  角色外貌描述和场景提示词已入库，可在「制作」阶段批量生成图片，也可复制提示词到外部工具生成后上传。
                </p>
              </div>
            </div>
          </div>
        </div>
      </ScrollArea>
    </div>
  )
}

