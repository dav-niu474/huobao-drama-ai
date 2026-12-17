import { AnimatePresence, motion } from 'framer-motion'
import {
  Loader2, Upload, FileText, Check, Sparkles,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { GENRE_OPTIONS, STYLE_OPTIONS } from './constants'
import type { ScriptUploadDialogState } from './use-script-upload-dialog'

type DialogStepsProps = Pick<
  ScriptUploadDialogState,
  | 'step'
  | 'setStep'
  | 'fileName'
  | 'charCount'
  | 'parsing'
  | 'creating'
  | 'uploading'
  | 'parseProgress'
  | 'title'
  | 'setTitle'
  | 'genre'
  | 'setGenre'
  | 'style'
  | 'setStyle'
  | 'episodes'
  | 'autoPipeline'
  | 'setAutoPipeline'
  | 'characters'
  | 'scenes'
  | 'props'
  | 'dragging'
  | 'setDragging'
  | 'fileInputRef'
  | 'handleDragOver'
  | 'handleDragLeave'
  | 'handleDrop'
  | 'handleFileSelect'
  | 'handleAiParse'
  | 'handleCreate'
  | 'updateEpisodeTitle'
>

export function DialogSteps({
  step,
  setStep,
  fileName,
  charCount,
  parsing,
  creating,
  uploading,
  parseProgress,
  title,
  setTitle,
  genre,
  setGenre,
  style,
  setStyle,
  episodes,
  autoPipeline,
  setAutoPipeline,
  characters,
  scenes,
  props,
  dragging,
  setDragging,
  fileInputRef,
  handleDragOver,
  handleDragLeave,
  handleDrop,
  handleFileSelect,
  handleAiParse,
  handleCreate,
  updateEpisodeTitle,
}: DialogStepsProps) {
  return (
        <AnimatePresence mode="wait">
          {/* ── Step 0: Upload ── */}
          {step === 0 && (
            <motion.div
              key="upload"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              className="space-y-4"
            >
              {/* Drop zone */}
              <div
                onDragOver={uploading ? undefined : handleDragOver}
                onDragLeave={uploading ? undefined : handleDragLeave}
                onDrop={uploading ? undefined : handleDrop}
                className={`border-2 border-dashed rounded-xl p-8 flex flex-col items-center gap-3 transition-colors ${
                  uploading
                    ? 'border-primary/30 bg-primary/5 cursor-wait'
                    : dragging
                      ? 'border-primary bg-primary/5 cursor-pointer'
                      : 'border-border/60 hover:border-primary/40 cursor-pointer'
                }`}
                onClick={uploading ? undefined : () => fileInputRef.current?.click()}
              >
                {uploading ? (
                  <>
                    <Loader2 className="size-8 text-primary animate-spin" />
                    <p className="text-sm font-medium text-primary">正在上传文件...</p>
                    {fileName && (
                      <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-muted/50">
                        <FileText className="size-4 text-muted-foreground" />
                        <span className="text-xs truncate max-w-[200px]">{fileName}</span>
                      </div>
                    )}
                    <p className="text-xs text-muted-foreground/60">请稍候，文件上传中</p>
                  </>
                ) : (
                  <>
                    <Upload className={`size-8 ${dragging ? 'text-primary' : 'text-muted-foreground'}`} />
                    <p className="text-sm text-muted-foreground">拖拽文件到此处上传</p>
                    <p className="text-xs text-muted-foreground/70">或点击选择文件</p>
                    <p className="text-xs text-muted-foreground/50 mt-1">
                      支持 .txt .md .docx .pdf
                    </p>
                    <p className="text-[10px] text-muted-foreground/40">最大 10MB</p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={(e) => {
                        e.stopPropagation()
                        fileInputRef.current?.click()
                      }}
                    >
                      选择文件
                    </Button>
                  </>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,.docx,.pdf"
                className="hidden"
                disabled={uploading}
                onChange={handleFileSelect}
              />

              <p className="text-xs text-muted-foreground">
                💡 AI将自动识别剧本结构，拆分集数，推断题材和风格
              </p>
            </motion.div>
          )}

          {step === 1 && (
            <motion.div
              key="parsing"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              className="space-y-4"
            >
              {/* File info */}
              <div className="flex items-center gap-2 p-3 rounded-lg bg-muted/50">
                <FileText className="size-4 text-muted-foreground" />
                <span className="text-sm flex-1 truncate">{fileName}</span>
                <span className="text-xs text-muted-foreground">{charCount.toLocaleString()}字</span>
                <span className="text-xs text-green-500">✓ 已上传</span>
              </div>

              {parsing ? (
                <div className="flex flex-col items-center gap-3 py-6">
                  <Loader2 className="size-6 text-primary animate-spin" />
                  <p className="text-sm font-medium text-primary">
                    {parseProgress || 'AI正在分析剧本结构...'}
                  </p>
                  <p className="text-xs text-muted-foreground/60">识别集数、推断题材和风格</p>
                  {/* 进度条动画 */}
                  <div className="w-48 h-1.5 bg-muted rounded-full overflow-hidden mt-1">
                    <div className="h-full bg-primary rounded-full animate-pulse" style={{ width: '60%' }} />
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3 py-6">
                  <Check className="size-6 text-green-500" />
                  <p className="text-sm">基础解析已完成</p>
                  <p className="text-xs text-muted-foreground">
                    识别到 {episodes.length} 集内容
                  </p>
                </div>
              )}

              <div className="flex gap-3 justify-end">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setStep(0)}
                  disabled={parsing}
                >
                  重新上传
                </Button>
                <Button
                  size="sm"
                  onClick={handleAiParse}
                  disabled={parsing}
                >
                  {parsing ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      AI解析中...
                    </>
                  ) : (
                    <>
                      <Sparkles className="size-3.5" />
                      AI增强解析
                    </>
                  )}
                </Button>
                <Button
                  size="sm"
                  onClick={() => setStep(2)}
                  disabled={parsing}
                >
                  使用当前结果
                </Button>
              </div>
            </motion.div>
          )}

          {/* ── Step 2: Confirm ── */}
          {step === 2 && (
            <motion.div
              key="confirm"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              className="space-y-4 max-h-[60vh] overflow-y-auto"
            >
              {/* File info bar */}
              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-muted/50">
                <FileText className="size-4 text-muted-foreground" />
                <span className="text-sm flex-1 truncate">{fileName}</span>
                <span className="text-xs text-muted-foreground">{charCount.toLocaleString()}字</span>
                <span className="text-xs text-green-500">✓ 已解析</span>
              </div>

              {/* Title */}
              <div className="space-y-1.5">
                <label className="text-sm font-medium">项目名称</label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="输入项目名称"
                />
              </div>

              {/* Genre + Style */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">题材</label>
                  <Select value={genre} onValueChange={setGenre}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {GENRE_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">视觉风格</label>
                  <Select value={style} onValueChange={setStyle}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STYLE_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Episodes */}
              <div className="space-y-1.5">
                <label className="text-sm font-medium">
                  识别到 {episodes.length} 集内容
                  <span className="text-muted-foreground font-normal ml-1">(可编辑标题)</span>
                </label>
                <div className="space-y-2">
                  {episodes.map((ep, i) => (
                    <div
                      key={i}
                      className="flex items-center gap-2 p-2.5 rounded-lg bg-muted/30 border border-border/50"
                    >
                      <span className="text-xs text-muted-foreground bg-muted rounded px-1.5 py-0.5 shrink-0">
                        第{i + 1}集
                      </span>
                      <Input
                        value={ep.title}
                        onChange={(e) => updateEpisodeTitle(i, e.target.value)}
                        className="h-7 text-xs border-0 bg-transparent focus-visible:ring-0 p-0"
                      />
                      <span className="text-xs text-muted-foreground shrink-0">
                        {ep.rawContent.length.toLocaleString()}字
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Extracted Characters */}
              {characters.length > 0 && (
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">
                    检测到 {characters.length} 个角色
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {characters.map((char, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-muted/60 border border-border/40"
                      >
                        <span className="font-medium">{char.name}</span>
                        <span className="text-muted-foreground">
                          {char.role === 'protagonist' ? '主角' : char.role === 'minor' ? '龙套' : '配角'}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Extracted Scenes */}
              {scenes.length > 0 && (
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">
                    检测到 {scenes.length} 个场景
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {scenes.map((scene, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-muted/60 border border-border/40"
                      >
                        <span className="font-medium">{scene.location}</span>
                        <span className="text-muted-foreground">
                          {scene.timeOfDay === 'day' ? '日' :
                           scene.timeOfDay === 'night' ? '夜' :
                           scene.timeOfDay === 'dawn' ? '黎明' :
                           scene.timeOfDay === 'dusk' ? '黄昏' :
                           scene.timeOfDay === 'morning' ? '上午' :
                           scene.timeOfDay === 'afternoon' ? '下午' :
                           scene.timeOfDay === 'evening' ? '傍晚' : scene.timeOfDay}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Extracted Props */}
              {props.length > 0 && (
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">
                    检测到 {props.length} 个道具
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {props.map((prop, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-muted/60 border border-border/40"
                      >
                        <span className="font-medium">{prop.name}</span>
                        {prop.description && (
                          <span className="text-muted-foreground">{prop.description.slice(0, 20)}{prop.description.length > 20 ? '...' : ''}</span>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Auto pipeline checkbox */}
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoPipeline}
                  onChange={(e) => setAutoPipeline(e.target.checked)}
                  className="rounded border-border"
                />
                <span className="text-sm text-muted-foreground">自动启动AI改写管线</span>
              </label>

              {/* Actions */}
              <div className="flex gap-3 justify-end pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setStep(1)}
                  disabled={creating}
                >
                  重新解析
                </Button>
                <Button
                  size="sm"
                  onClick={handleCreate}
                  disabled={!title.trim() || creating}
                  className="amber-glow"
                >
                  {creating ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      创建中...
                    </>
                  ) : (
                    '确认创建项目'
                  )}
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
  )
}
