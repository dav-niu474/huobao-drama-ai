// ============================================================
// Asset Bible — 角色/场景「圣经」结构化锚点（PR #145 continuation）
//
// 设计原则（2026-12-19 定版）：
// - 圣经是下游生成的唯一事实源：设定图提示词由圣经分层编译，
//   不再靠一段自由文本描述反复抽卡。
// - 解析永远容错（存量 JSON 字符串 / 对象 / 空值 / LLM 别名字段），
//   归一化后所有字段都是确定的 string（anchorWords 为 string[]）。
// - legacy 简单描述只播种、不冒充完整：存量 appearance 进 face，
//   完整度仍低、ready=false，生成路由据此决定放行存量或要求补全。
// - 编译器确定性：同一输入永远同一输出；editablePrompt 是追加的
//   用户覆盖层，绝不替换圣经层。
// ============================================================

export interface CharacterBible {
  identity: string
  face: string
  hair: string
  body: string
  wardrobe: string
  materials: string
  palette: string
  performance: string
  anchorWords: string[]
  taboos: string
  voice: string
}

export interface SceneBible {
  space: string
  setDressing: string
  materials: string
  timeLight: string
  colorTemp: string
  mood: string
  lens: string
  taboos: string
}
export interface PropBible { type: string; materials: string; scale: string; palette: string; eraWear: string; signatureDetails: string; taboos: string }

export interface ColorScript {
  primary: string
  secondary: string
  accent: string
  notes: string
}

export interface LegacyCharacterFields {
  appearance?: string | number | null
  personality?: string | number | null
  age?: string | number | null
  gender?: string | number | null
  voiceStyle?: string | number | null
}

export interface LegacySceneFields {
  location?: string | number | null
  description?: string | number | null
  timeOfDay?: string | number | null
  prompt?: string | number | null
}

export interface BibleAssessment {
  /** 0-100，字段加权完整度 */
  score: number
  /** 未达标（空或过短/锚点词数量不对）的字段 key */
  missing: string[]
  /** 可直接进入生成：score>=70 且核心字段齐全（角色另需锚点词 3-5） */
  ready: boolean
}

export interface PromptLayer {
  key: string
  label: string
  text: string
  /** 该层是否有圣经/风格内容支撑（固定层恒为 true；仅有名字不算 identity present） */
  present: boolean
}

export interface CompiledBiblePrompt {
  prompt: string
  negativePrompt: string
  layers: PromptLayer[]
  /** 0-100，分层加权覆盖率：固定层只占小权重，空圣经不会虚高 */
  coverage: number
  /** present=false 的层 key（不含用户补充层） */
  missingLayers: string[]
  ready: boolean
  /** not ready 时的修复路径文案；ready 时为 undefined */
  fix?: string
  assessment: BibleAssessment
}

export interface DistinctivenessWarning {
  aId: string
  bId: string
  aName: string
  bName: string
  shared: string[]
  suggestion: string
}

/** Storyboard.assetRefs 归一化形态：资产 id -> 生成时记录的 bibleVersion */
export type AssetRefs = Record<string, number>

export const CHARACTER_BIBLE_FIELDS = [
  'identity', 'face', 'hair', 'body', 'wardrobe', 'materials',
  'palette', 'performance', 'anchorWords', 'taboos', 'voice',
] as const satisfies readonly (keyof CharacterBible)[]

export const SCENE_BIBLE_FIELDS = [
  'space', 'setDressing', 'materials', 'timeLight',
  'colorTemp', 'mood', 'lens', 'taboos',
] as const satisfies readonly (keyof SceneBible)[]
export const PROP_BIBLE_FIELDS = ['type','materials','scale','palette','eraWear','signatureDetails','taboos'] as const satisfies readonly (keyof PropBible)[]
export const PROP_BIBLE_FIELD_LABELS: Record<keyof PropBible,string> = { type:'类型/形制', materials:'材质', scale:'尺寸感', palette:'颜色', eraWear:'年代磨损', signatureDetails:'标志细节', taboos:'禁忌' }

export const CHARACTER_BIBLE_FIELD_LABELS: Record<keyof CharacterBible, string> = {
  identity: '身份定位',
  face: '面部特征',
  hair: '发型发色',
  body: '体型体态',
  wardrobe: '服装造型',
  materials: '材质细节',
  palette: '角色配色',
  performance: '神态表演',
  anchorWords: '锚点词',
  taboos: '禁忌',
  voice: '音色',
}

export const SCENE_BIBLE_FIELD_LABELS: Record<keyof SceneBible, string> = {
  space: '空间结构',
  setDressing: '陈设道具',
  materials: '材质质感',
  timeLight: '时间与光线',
  colorTemp: '色温',
  mood: '氛围情绪',
  lens: '镜头语言',
  taboos: '禁忌',
}

export function emptyCharacterBible(): CharacterBible {
  return {
    identity: '', face: '', hair: '', body: '', wardrobe: '', materials: '',
    palette: '', performance: '', anchorWords: [], taboos: '', voice: '',
  }
}

export function emptySceneBible(): SceneBible {
  return {
    space: '', setDressing: '', materials: '', timeLight: '',
    colorTemp: '', mood: '', lens: '', taboos: '',
  }
}
export function emptyPropBible(): PropBible { return { type:'', materials:'', scale:'', palette:'', eraWear:'', signatureDetails:'', taboos:'' } }

export function emptyColorScript(): ColorScript {
  return { primary: '', secondary: '', accent: '', notes: '' }
}

// ---------- 解析工具 ----------

function toRecord(raw: unknown): Record<string, unknown> | null {
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (!trimmed) return null
    try {
      const parsed: unknown = JSON.parse(trimmed)
      return toRecord(parsed)
    } catch {
      return null
    }
  }
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>
  }
  return null
}

function str(value: unknown): string {
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return ''
}

/** 主字段为空时才看别名（LLM/提取器偶尔输出 clothing、hairstyle 等） */
function pick(record: Record<string, unknown> | null, key: string, aliases: string[] = []): string {
  if (!record) return ''
  const main = str(record[key])
  if (main) return main
  for (const alias of aliases) {
    const value = str(record[alias])
    if (value) return value
  }
  return ''
}

function parseAnchorWords(value: unknown): string[] {
  const rawList: string[] = Array.isArray(value)
    ? value.map((item) => str(item))
    : typeof value === 'string'
      ? value.split(/[,，、;；\n]/).map((item) => item.trim())
      : []
  const seen = new Set<string>()
  const words: string[] = []
  for (const word of rawList) {
    if (!word) continue
    const norm = word.toLowerCase()
    if (seen.has(norm)) continue
    seen.add(norm)
    words.push(word)
    if (words.length >= 12) break
  }
  return words
}

function characterFromRecord(record: Record<string, unknown> | null): CharacterBible {
  if (!record) return emptyCharacterBible()
  const anchorRaw = record.anchorWords ?? record.anchor_words ?? record.anchors ?? record.keywords
  return {
    identity: pick(record, 'identity', ['role', 'background', 'positioning']),
    face: pick(record, 'face', ['facialFeatures', 'facial_features', 'features']),
    hair: pick(record, 'hair', ['hairstyle', 'hairStyle', 'hair_style']),
    body: pick(record, 'body', ['build', 'figure', 'physique']),
    wardrobe: pick(record, 'wardrobe', ['clothing', 'outfit', 'costume', 'attire']),
    materials: pick(record, 'materials', ['material', 'fabrics', 'texture']),
    palette: pick(record, 'palette', ['colorPalette', 'color_palette', 'colors', 'colorScheme']),
    performance: pick(record, 'performance', ['expression', 'expressions', 'acting', 'demeanor']),
    anchorWords: parseAnchorWords(anchorRaw),
    taboos: pick(record, 'taboos', ['taboo', 'forbidden', 'negative', 'avoid']),
    voice: pick(record, 'voice', ['voiceStyle', 'voice_style', 'timbre']),
  }
}

function sceneFromRecord(record: Record<string, unknown> | null): SceneBible {
  if (!record) return emptySceneBible()
  return {
    space: pick(record, 'space', ['setting', 'layout', 'spatialLayout', 'environment']),
    setDressing: pick(record, 'setDressing', ['set_dressing', 'props', 'decor', 'furnishing', 'dressing']),
    materials: pick(record, 'materials', ['material', 'texture', 'textures']),
    timeLight: pick(record, 'timeLight', ['time_light', 'lighting', 'timeAndLight', 'light']),
    colorTemp: pick(record, 'colorTemp', ['color_temp', 'colorTemperature', 'temperature']),
    mood: pick(record, 'mood', ['atmosphere', 'ambience', 'tone']),
    lens: pick(record, 'lens', ['camera', 'shot', 'framing', 'cinematography']),
    taboos: pick(record, 'taboos', ['taboo', 'forbidden', 'negative', 'avoid']),
  }
}
function propFromRecord(record: Record<string, unknown> | null): PropBible { if (!record) return emptyPropBible(); return { type:pick(record,'type',['kind','category']), materials:pick(record,'materials',['material']), scale:pick(record,'scale',['size']), palette:pick(record,'palette',['color','colors']), eraWear:pick(record,'eraWear',['wear','aging']), signatureDetails:pick(record,'signatureDetails',['details','signature']), taboos:pick(record,'taboos',['taboo','forbidden','avoid']) } }
export function isPropBibleEmpty(raw: unknown): boolean { const b=propFromRecord(toRecord(raw)); return PROP_BIBLE_FIELDS.every(f=>!b[f]) }
export function parsePropBible(raw: unknown, legacy?: {description?: unknown; category?: unknown}): PropBible { const b=propFromRecord(toRecord(raw)); if (legacy && isPropBibleEmpty(b)) { b.signatureDetails=str(legacy.description); const c=str(legacy.category); if(c && c!=='other') b.type=c } return b }
const PROP_WEIGHTS: Record<keyof PropBible,number> = {type:15,materials:20,scale:10,palette:15,eraWear:10,signatureDetails:20,taboos:10}
export function assessPropBible(input: PropBible): BibleAssessment {
  const b = parsePropBible(input)
  let score = 0
  const missing: string[] = []
  for (const field of PROP_BIBLE_FIELDS) {
    const credit = textCredit(b[field], PROP_WEIGHTS[field])
    score += credit
    if (credit < PROP_WEIGHTS[field]) missing.push(field)
  }
  const rounded = Math.round(score)
  const ready = rounded >= 70 && Boolean(b.type && b.materials && b.signatureDetails)
  return { score: rounded, missing, ready }
}

export function isCharacterBibleEmpty(raw: unknown): boolean {
  const bible = characterFromRecord(toRecord(raw))
  return CHARACTER_BIBLE_FIELDS.every((field) =>
    field === 'anchorWords' ? bible.anchorWords.length === 0 : !bible[field],
  )
}

export function isSceneBibleEmpty(raw: unknown): boolean {
  const bible = sceneFromRecord(toRecord(raw))
  return SCENE_BIBLE_FIELDS.every((field) => !bible[field])
}

/**
 * 解析角色圣经。legacy 播种规则：
 * - 圣经整体为空时，appearance 进 face（简单描述反映为不完整，不冒充齐全）；
 * - identity 为空时由 gender/age/personality 拼；
 * - voice 为空时取 voiceStyle。
 * 圣经已有内容时绝不拿 legacy 覆盖或补齐 face/wardrobe 等生成关键字段。
 */
export function parseCharacterBible(raw: unknown, legacy?: LegacyCharacterFields): CharacterBible {
  const bible = characterFromRecord(toRecord(raw))
  if (!legacy) return bible
  const wasEmpty = isCharacterBibleEmpty(bible)

  if (!bible.identity) {
    const age = str(legacy.age)
    const ageText = age ? (/^\d+$/.test(age) ? `${age}岁` : age) : ''
    bible.identity = [str(legacy.gender), ageText, str(legacy.personality)]
      .filter(Boolean)
      .join('，')
  }
  if (wasEmpty && str(legacy.appearance)) {
    bible.face = str(legacy.appearance)
  }
  if (!bible.voice && str(legacy.voiceStyle)) {
    bible.voice = str(legacy.voiceStyle)
  }
  return bible
}

/**
 * 解析场景圣经。legacy 播种规则：
 * - 圣经整体为空时，location + (description || prompt) 进 space；
 * - timeLight 为空时取 timeOfDay。
 */
export function parseSceneBible(raw: unknown, legacy?: LegacySceneFields): SceneBible {
  const bible = sceneFromRecord(toRecord(raw))
  if (!legacy) return bible
  const wasEmpty = isSceneBibleEmpty(bible)

  if (wasEmpty) {
    const detail = str(legacy.description) || str(legacy.prompt)
    bible.space = [str(legacy.location), detail].filter(Boolean).join('，')
  }
  if (!bible.timeLight && str(legacy.timeOfDay)) {
    bible.timeLight = str(legacy.timeOfDay)
  }
  return bible
}

export function parseColorScript(raw: unknown): ColorScript {
  const record = toRecord(raw)
  if (!record) return emptyColorScript()
  return {
    primary: pick(record, 'primary', ['primaryColor', 'primary_color', 'main', 'dominant']),
    secondary: pick(record, 'secondary', ['secondaryColor', 'secondary_color']),
    accent: pick(record, 'accent', ['accentColor', 'accent_color', 'highlight']),
    notes: pick(record, 'notes', ['note', 'description', 'rule', 'rules']),
  }
}

// ---------- 完整度评估 ----------

const CHARACTER_WEIGHTS: Record<keyof CharacterBible, number> = {
  identity: 10, face: 15, hair: 12, body: 8, wardrobe: 15, materials: 8,
  palette: 8, performance: 6, anchorWords: 12, taboos: 3, voice: 3,
}

const SCENE_WEIGHTS: Record<keyof SceneBible, number> = {
  space: 20, setDressing: 18, materials: 12, timeLight: 16,
  colorTemp: 10, mood: 10, lens: 8, taboos: 6,
}

/** 文本字段：>=4 字满分，1-3 字半分（过短不足以锚定），空 0 分 */
function textCredit(value: string, weight: number): number {
  const length = [...value.trim()].length
  if (length >= 4) return weight
  if (length >= 1) return weight / 2
  return 0
}

export function assessCharacterBible(bible: CharacterBible): BibleAssessment {
  const b = parseCharacterBible(bible)
  let score = 0
  const missing: string[] = []
  for (const field of CHARACTER_BIBLE_FIELDS) {
    const weight = CHARACTER_WEIGHTS[field]
    const credit = field === 'anchorWords'
      ? (b.anchorWords.length >= 3 && b.anchorWords.length <= 5
          ? weight
          : b.anchorWords.length > 0 ? weight / 2 : 0)
      : textCredit(b[field], weight)
    score += credit
    if (credit < weight) missing.push(field)
  }
  const rounded = Math.round(score)
  const ready =
    rounded >= 70 &&
    b.anchorWords.length >= 3 && b.anchorWords.length <= 5 &&
    Boolean(b.face && b.hair && b.wardrobe)
  return { score: rounded, missing, ready }
}

export function assessSceneBible(bible: SceneBible): BibleAssessment {
  const b = parseSceneBible(bible)
  let score = 0
  const missing: string[] = []
  for (const field of SCENE_BIBLE_FIELDS) {
    const weight = SCENE_WEIGHTS[field]
    const credit = textCredit(b[field], weight)
    score += credit
    if (credit < weight) missing.push(field)
  }
  const rounded = Math.round(score)
  const ready = rounded >= 70 && Boolean(b.space && b.setDressing && b.timeLight)
  return { score: rounded, missing, ready }
}

// ---------- 分层编译器 ----------

// 固定层文案与 image-generation.ts 的 character_sheet / scene 口径一致，
// 避免圣经编译与旧通道给出两套构图指令。
const SHEET_COMPOSITION =
  'single character design sheet, left large headshot portrait close-up, right three full-body views front side back, same outfit and same scale, clean white or light background, no text labels or watermark'
const SHEET_LIGHTING = 'even neutral studio lighting, soft shadows, true colors, no dramatic color cast'
const SHEET_QUALITY =
  'highly detailed, sharp focus, consistent identity and proportions across all views, professional character design'
const SHEET_NEGATIVE =
  'blurry, low quality, inconsistent proportions, inconsistent identity, extra limbs, watermark, text, signature, cluttered background'

const SCENE_COMPOSITION =
  'cinematic establishing shot, foreground midground and background depth, deliberate wide composition, empty scene with no people'
const SCENE_QUALITY =
  'highly detailed, sharp focus, coherent spatial layout, professional production design'
const SCENE_NEGATIVE =
  'blurry, low quality, amateur composition, watermark, text overlay, unwanted people, distorted architecture'

interface LayerDraft extends PromptLayer {
  weight: number
  /** 0-1，该层子字段填充比例，用于 coverage 加权 */
  fraction: number
}

function colorScriptText(color: ColorScript): string {
  return [
    color.primary && `主色 ${color.primary}`,
    color.secondary && `辅色 ${color.secondary}`,
    color.accent && `点缀色 ${color.accent}`,
    color.notes,
  ].filter(Boolean).join('，')
}

function styleLayer(projectStyle: string, color: ColorScript): LayerDraft {
  const colorText = colorScriptText(color)
  const text = [projectStyle, colorText && `全剧色彩脚本：${colorText}`].filter(Boolean).join('；')
  return {
    key: 'style', label: '项目风格与色彩脚本', text,
    present: Boolean(text), weight: 0, // 权重由调用方按角色/场景设定
    fraction: (projectStyle ? 0.5 : 0) + (colorText ? 0.5 : 0),
  }
}

function finishCompile(
  drafts: LayerDraft[],
  assessment: BibleAssessment,
  fix: string | undefined,
  editablePrompt: string,
): CompiledBiblePrompt {
  const coverage = Math.max(0, Math.min(100,
    Math.round(drafts.reduce((sum, layer) => sum + layer.weight * layer.fraction, 0)),
  ))
  const missingLayers = drafts.filter((layer) => !layer.present).map((layer) => layer.key)
  const negative = drafts.find((layer) => layer.key === 'negative')

  const promptParts = drafts
    .filter((layer) => layer.key !== 'negative' && layer.text)
    .map((layer) => layer.text)
  if (editablePrompt) promptParts.push(editablePrompt)

  const layers: PromptLayer[] = drafts.map(({ key, label, text, present }) => ({ key, label, text, present }))
  if (editablePrompt) {
    layers.push({ key: 'user', label: '用户补充', text: editablePrompt, present: true })
  }

  return {
    prompt: promptParts.join('; '),
    negativePrompt: negative?.text ?? '',
    layers,
    coverage,
    missingLayers,
    ready: assessment.ready,
    ...(assessment.ready ? {} : { fix }),
    assessment,
  }
}

function characterFix(bible: CharacterBible, assessment: BibleAssessment): string {
  const labels = assessment.missing.map(
    (field) => CHARACTER_BIBLE_FIELD_LABELS[field as keyof CharacterBible] ?? field,
  )
  const anchorNote = bible.anchorWords.length < 3 || bible.anchorWords.length > 5
    ? `锚点词需 3-5 个（当前 ${bible.anchorWords.length} 个）`
    : ''
  return [
    `角色圣经未达生成标准（完整度 ${assessment.score}/100）`,
    labels.length ? `待补全：${labels.join('、')}` : '',
    anchorNote,
    '补全后重新生成，或点击「一键补全圣经」自动补全再确认',
  ].filter(Boolean).join('；')
}

function sceneFix(assessment: BibleAssessment): string {
  const labels = assessment.missing.map(
    (field) => SCENE_BIBLE_FIELD_LABELS[field as keyof SceneBible] ?? field,
  )
  return [
    `场景圣经未达生成标准（完整度 ${assessment.score}/100）`,
    labels.length ? `待补全：${labels.join('、')}` : '',
    '补全后重新生成，或点击「一键补全圣经」自动补全再确认',
  ].filter(Boolean).join('；')
}

export interface CompileCharacterSheetInput {
  name: string
  bible: CharacterBible | string | null | undefined
  colorScript?: ColorScript | string | null
  projectStyle?: string | null
  editablePrompt?: string | null
}

/**
 * 角色设定图提示词分层编译。层序固定：
 * identity/appearance/wardrobe/composition/lighting/style/quality/negative，
 * editablePrompt 作为 user 层追加在末尾，不替换任何圣经层。
 */
export function compileCharacterSheetPrompt(input: CompileCharacterSheetInput): CompiledBiblePrompt {
  const bible = parseCharacterBible(input.bible)
  const color = parseColorScript(input.colorScript)
  const projectStyle = str(input.projectStyle)
  const assessment = assessCharacterBible(bible)

  const anchorFraction = bible.anchorWords.length >= 3 && bible.anchorWords.length <= 5
    ? 1
    : bible.anchorWords.length > 0 ? 0.5 : 0
  const identityText = [
    str(input.name),
    bible.identity,
    bible.anchorWords.length ? `锚点词：${bible.anchorWords.join('、')}` : '',
    bible.performance && `神态表演：${bible.performance}`,
  ].filter(Boolean).join('；')
  const appearanceText = [bible.face, bible.hair, bible.body].filter(Boolean).join('；')
  const wardrobeText = [
    bible.wardrobe,
    bible.materials && `材质：${bible.materials}`,
    bible.palette && `配色：${bible.palette}`,
  ].filter(Boolean).join('；')
  const style = styleLayer(projectStyle, color)
  style.weight = 15

  const drafts: LayerDraft[] = [
    {
      key: 'identity', label: '身份与锚点', text: identityText,
      present: Boolean(bible.identity || bible.anchorWords.length || bible.performance),
      weight: 20,
      fraction: ((bible.identity ? 1 : 0) + anchorFraction + (bible.performance ? 1 : 0)) / 3,
    },
    {
      key: 'appearance', label: '面部发型体型', text: appearanceText,
      present: Boolean(appearanceText), weight: 25,
      fraction: [bible.face, bible.hair, bible.body].filter(Boolean).length / 3,
    },
    {
      key: 'wardrobe', label: '服装材质配色', text: wardrobeText,
      present: Boolean(wardrobeText), weight: 20,
      fraction: [bible.wardrobe, bible.materials, bible.palette].filter(Boolean).length / 3,
    },
    { key: 'composition', label: '设定图构图', text: SHEET_COMPOSITION, present: true, weight: 5, fraction: 1 },
    { key: 'lighting', label: '光线', text: SHEET_LIGHTING, present: true, weight: 5, fraction: 1 },
    style,
    { key: 'quality', label: '质量', text: SHEET_QUALITY, present: true, weight: 5, fraction: 1 },
    {
      key: 'negative', label: '负面约束',
      text: [bible.taboos && `禁忌：${bible.taboos}`, SHEET_NEGATIVE].filter(Boolean).join(', '),
      present: true, weight: 5, fraction: 1,
    },
  ]

  return finishCompile(drafts, assessment, characterFix(bible, assessment), str(input.editablePrompt))
}

export interface CompileSceneInput {
  name?: string | null
  bible: SceneBible | string | null | undefined
  colorScript?: ColorScript | string | null
  projectStyle?: string | null
  editablePrompt?: string | null
}

/**
 * 场景图提示词分层编译，层 key 与角色一致便于 UI 通用渲染：
 * identity=空间身份，appearance=陈设材质，wardrobe=氛围与镜头，
 * lighting 由圣经 timeLight/colorTemp 决定（空则该层缺失、不臆造）。
 */
export function compileScenePrompt(input: CompileSceneInput): CompiledBiblePrompt {
  const bible = parseSceneBible(input.bible)
  const color = parseColorScript(input.colorScript)
  const projectStyle = str(input.projectStyle)
  const assessment = assessSceneBible(bible)

  const identityText = [str(input.name), bible.space].filter(Boolean).join('；')
  const appearanceText = [
    bible.setDressing,
    bible.materials && `材质：${bible.materials}`,
  ].filter(Boolean).join('；')
  const moodText = [
    bible.mood && `氛围：${bible.mood}`,
    bible.lens && `镜头：${bible.lens}`,
  ].filter(Boolean).join('；')
  const lightingText = [
    bible.timeLight,
    bible.colorTemp && `色温：${bible.colorTemp}`,
  ].filter(Boolean).join('；')
  const style = styleLayer(projectStyle, color)
  style.weight = 10

  const drafts: LayerDraft[] = [
    {
      key: 'identity', label: '空间身份', text: identityText,
      present: Boolean(bible.space), weight: 20, fraction: bible.space ? 1 : 0,
    },
    {
      key: 'appearance', label: '陈设与材质', text: appearanceText,
      present: Boolean(appearanceText), weight: 25,
      fraction: [bible.setDressing, bible.materials].filter(Boolean).length / 2,
    },
    {
      key: 'wardrobe', label: '氛围与镜头', text: moodText,
      present: Boolean(moodText), weight: 15,
      fraction: [bible.mood, bible.lens].filter(Boolean).length / 2,
    },
    { key: 'composition', label: '场景构图', text: SCENE_COMPOSITION, present: true, weight: 5, fraction: 1 },
    {
      key: 'lighting', label: '时间与光线', text: lightingText,
      present: Boolean(lightingText), weight: 15,
      fraction: [bible.timeLight, bible.colorTemp].filter(Boolean).length / 2,
    },
    style,
    { key: 'quality', label: '质量', text: SCENE_QUALITY, present: true, weight: 5, fraction: 1 },
    {
      key: 'negative', label: '负面约束',
      text: [bible.taboos && `禁忌：${bible.taboos}`, SCENE_NEGATIVE].filter(Boolean).join(', '),
      present: true, weight: 5, fraction: 1,
    },
  ]

  return finishCompile(drafts, assessment, sceneFix(assessment), str(input.editablePrompt))
}


export interface CompilePropSheetInput {
  name: string
  bible: PropBible | string | null | undefined
  colorScript?: ColorScript | string | null
  projectStyle?: string | null
  editablePrompt?: string | null
}

const PROP_SHEET_COMPOSITION =
  'single white-background prop design sheet, front side back views of the same prop in one image at identical scale, plus one close-up of the signature details, no hands, no people, no text labels or watermark'
const PROP_SHEET_LIGHTING = 'even neutral studio lighting, soft shadows, true colors, clean white background'
const PROP_SHEET_QUALITY =
  'highly detailed, sharp focus, consistent shape scale and materials across all views, professional prop design'
const PROP_SHEET_NEGATIVE =
  'blurry, low quality, inconsistent prop shape, inconsistent scale, hands, people, watermark, text, labels, cluttered background'

function propFix(assessment: BibleAssessment): string {
  const labels = assessment.missing.map(
    (field) => PROP_BIBLE_FIELD_LABELS[field as keyof PropBible] ?? field,
  )
  return [
    `道具圣经未达生成标准（完整度 ${assessment.score}/100）`,
    labels.length ? `待补全：${labels.join('、')}` : '',
    '补全后重新生成，或点击「一键补全圣经」自动补全再确认',
  ].filter(Boolean).join('；')
}

/**
 * 道具设定图提示词分层编译，层 key 与角色/场景一致：
 * identity=名称与类型/形制，appearance=材质尺寸颜色磨损，
 * wardrobe=标志细节，构图为一张白底多角度（正/侧/背+细节特写）。
 */
export function compilePropSheetPrompt(input: CompilePropSheetInput): CompiledBiblePrompt {
  const bible = parsePropBible(input.bible)
  const color = parseColorScript(input.colorScript)
  const projectStyle = str(input.projectStyle)
  const assessment = assessPropBible(bible)

  const identityText = [str(input.name), bible.type].filter(Boolean).join('；')
  const appearanceText = [
    bible.materials && `材质：${bible.materials}`,
    bible.scale && `尺寸感：${bible.scale}`,
    bible.palette && `颜色：${bible.palette}`,
    bible.eraWear && `年代磨损：${bible.eraWear}`,
  ].filter(Boolean).join('；')
  const detailText = bible.signatureDetails && `标志细节：${bible.signatureDetails}`
  const style = styleLayer(projectStyle, color)
  style.weight = 10

  const drafts: LayerDraft[] = [
    {
      key: 'identity', label: '名称与类型', text: identityText,
      present: Boolean(bible.type), weight: 20, fraction: bible.type ? 1 : 0,
    },
    {
      key: 'appearance', label: '材质尺寸颜色磨损', text: appearanceText,
      present: Boolean(appearanceText), weight: 30,
      fraction: [bible.materials, bible.scale, bible.palette, bible.eraWear].filter(Boolean).length / 4,
    },
    {
      key: 'wardrobe', label: '标志细节', text: detailText,
      present: Boolean(detailText), weight: 20, fraction: bible.signatureDetails ? 1 : 0,
    },
    { key: 'composition', label: '设定图构图', text: PROP_SHEET_COMPOSITION, present: true, weight: 5, fraction: 1 },
    { key: 'lighting', label: '光线', text: PROP_SHEET_LIGHTING, present: true, weight: 5, fraction: 1 },
    style,
    { key: 'quality', label: '质量', text: PROP_SHEET_QUALITY, present: true, weight: 5, fraction: 1 },
    {
      key: 'negative', label: '负面约束',
      text: [bible.taboos && `禁忌：${bible.taboos}`, PROP_SHEET_NEGATIVE].filter(Boolean).join(', '),
      present: true, weight: 5, fraction: 1,
    },
  ]

  return finishCompile(drafts, assessment, propFix(assessment), str(input.editablePrompt))
}

// ---------- 角色区分度 ----------

function descriptorTokens(bible: CharacterBible): Set<string> {
  const tokens = new Set<string>()
  for (const field of [bible.hair, bible.wardrobe, bible.palette]) {
    for (const token of field.split(/[，、；;：:／/·\s]+/)) {
      const trimmed = token.trim()
      if ([...trimmed].length >= 2) tokens.add(trimmed.toLowerCase())
    }
  }
  return tokens
}

export interface DistinctivenessInput {
  id: string
  name: string
  bible: CharacterBible | string | null | undefined
}

/**
 * 两两比对锚点词与发型/服装/配色描述词。共享锚点词 >=2、
 * 或共享锚点词且有共享描述词、或共享描述词 >=3 时警告区分度不足。
 */
export function characterDistinctiveness(chars: DistinctivenessInput[]): DistinctivenessWarning[] {
  const parsed = chars.map((char) => ({ ...char, bible: parseCharacterBible(char.bible) }))
  const warnings: DistinctivenessWarning[] = []

  for (let i = 0; i < parsed.length; i++) {
    for (let j = i + 1; j < parsed.length; j++) {
      const a = parsed[i]
      const b = parsed[j]
      if (a.id === b.id) continue

      const bAnchors = new Set(b.bible.anchorWords.map((word) => word.toLowerCase()))
      const sharedAnchors = a.bible.anchorWords.filter((word) => bAnchors.has(word.toLowerCase()))

      const bTokens = descriptorTokens(b.bible)
      const sharedTokens = [...descriptorTokens(a.bible)].filter((token) => bTokens.has(token))

      const tooSimilar =
        sharedAnchors.length >= 2 ||
        (sharedAnchors.length >= 1 && sharedTokens.length >= 1) ||
        sharedTokens.length >= 3
      if (!tooSimilar) continue

      const shared = [...sharedAnchors]
      for (const token of sharedTokens) {
        if (!shared.some((item) => item.toLowerCase() === token)) shared.push(token)
      }
      warnings.push({
        aId: a.id, bId: b.id, aName: a.name, bName: b.name, shared,
        suggestion: `${a.name} 与 ${b.name} 区分度不足（共享：${shared.join('、')}），建议调整其中一人的发型、服装主色或标志性配饰，并改写锚点词。`,
      })
    }
  }
  return warnings
}

// ---------- 摘要（同步回 appearance / description） ----------

function truncate(text: string, max = 160): string {
  const chars = [...text]
  return chars.length <= max ? text : `${chars.slice(0, max - 1).join('')}…`
}

/** 圣经短摘要：角色同步到 appearance，场景同步到 description。按字段形态自动判别。 */
export function bibleSummary(
  bible: CharacterBible | SceneBible | PropBible | string | null | undefined,
): string {
  const record = toRecord(bible)
  const looksLikeScene = Boolean(
    record && ('space' in record || 'setDressing' in record || 'timeLight' in record),
  )
  if (record && ('signatureDetails' in record || 'eraWear' in record || ('type' in record && 'scale' in record))) { const b=parsePropBible(bible); return truncate([b.type,b.materials,b.scale,b.palette,b.eraWear,b.signatureDetails].filter(Boolean).join('；')) }
  if (looksLikeScene) {
    const b = parseSceneBible(bible)
    return truncate([b.space, b.setDressing, b.timeLight, b.mood].filter(Boolean).join('；'))
  }
  const b = parseCharacterBible(bible)
  return truncate(
    [b.identity, b.face, b.hair, b.wardrobe, b.anchorWords.join('、')]
      .filter(Boolean)
      .join('；'),
  )
}

// ---------- 资产版本过期判断 ----------

/**
 * 归一化 Storyboard.assetRefs。兼容形态：
 * - JSON 字符串；扁平 { [assetId]: bibleVersion }；
 * - { characters: {id: ver}, scenes: {id: ver} }；
 * - [{ id|characterId|sceneId, bibleVersion|version }]。
 */
export function parseAssetRefs(raw: unknown): AssetRefs {
  const refs: AssetRefs = {}
  const put = (id: unknown, version: unknown) => {
    const key = str(id)
    const num = typeof version === 'number' ? version : Number(str(version))
    if (key && Number.isFinite(num)) refs[key] = num
  }

  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (!trimmed) return refs
    try {
      return parseAssetRefs(JSON.parse(trimmed) as unknown)
    } catch {
      return refs
    }
  }
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const record = toRecord(item)
      if (!record) continue
      put(
        record.id ?? record.characterId ?? record.sceneId ?? record.propId ?? record.assetId,
        record.bibleVersion ?? record.version,
      )
    }
    return refs
  }
  const record = toRecord(raw)
  if (!record) return refs
  for (const [key, value] of Object.entries(record)) {
    if ((key === 'characters' || key === 'scenes' || key === 'props') && value && typeof value === 'object') {
      for (const [id, version] of Object.entries(value as Record<string, unknown>)) {
        put(id, version)
      }
    } else {
      put(key, value)
    }
  }
  return refs
}

/**
 * 分镜图是否因圣经更新而过期。current 只应传该分镜实际引用的资产
 * 当前 bibleVersion；记录版本与当前不一致、或未记录但当前版本 >0
 * （圣经在生成后才建立/更新）即过期。当前全为 0 且无记录不算过期。
 */
export function isAssetStale(
  assetRefs: unknown,
  current: Record<string, number> | Array<{ id: string; bibleVersion?: number | null }>,
): boolean {
  const refs = parseAssetRefs(assetRefs)
  const currentMap: Record<string, number> = Array.isArray(current)
    ? Object.fromEntries(current.map((item) => [item.id, item.bibleVersion ?? 0]))
    : current
  for (const [id, version] of Object.entries(currentMap)) {
    const recorded = refs[id]
    if (recorded === undefined) {
      if (version > 0) return true
    } else if (recorded !== version) {
      return true
    }
  }
  return false
}
