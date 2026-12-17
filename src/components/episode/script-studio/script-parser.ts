import type { ParsedScene, ReadLine } from './types'

/** Matches scene header lines like "1-1 李明家客厅 日" or "第 3 场 办公室 夜" */
const SCENE_HEADER_RE = /^\s*(\d+\s*-\s*\d+|第\s*\d+\s*[场幕])\s*(.*)$/
/** Time-of-day keyword, longest alternatives first to avoid partial matches */
const TIME_RE = /(日出|日落|黄昏|清晨|傍晚|深夜|日|夜)/
/** OS monologue, e.g. "李明OS（低声）：…" or "李明（OS）：…" */
const OS_MONO_RE = /OS\s*[（(]|[（(]\s*OS/

function splitNameTime(rest: string): { name: string; time: string } {
  let s = rest.trim()
  // Strip leading 内景· / 外景· prefixes
  s = s.replace(/^\s*[内外]景\s*[·•:：]?\s*/, '')
  const tm = s.match(TIME_RE)
  const time = tm ? tm[0] : ''
  if (tm) s = s.replace(tm[0], ' ')
  s = s.replace(/[·•、]/g, ' ')
  s = s.replace(/\s+/g, ' ').trim()
  return { name: s, time }
}

/**
 * Parse a script string into scenes. Scenes are delimited by header lines
 * (e.g. "1-1 李明家客厅 日" / "第 3 场 …") or by "---" separator lines.
 */
export function parseScenes(content: string): ParsedScene[] {
  if (!content || !content.trim()) return []
  const lines = content.split(/\r?\n/)
  const scenes: ParsedScene[] = []
  let current: {
    label: string
    name: string
    time: string
    rawLines: string[]
    startIndex: number
  } | null = null

  const flush = () => {
    if (!current) return
    scenes.push({
      label: current.label,
      name: current.name,
      time: current.time,
      raw: current.rawLines.join('\n'),
      startIndex: current.startIndex,
    })
    current = null
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const trimmed = line.trim()
    if (/^---+$/.test(trimmed) || /^-{3,}$/.test(trimmed)) {
      flush()
      continue
    }
    const hm = line.match(SCENE_HEADER_RE)
    if (hm) {
      flush()
      const { name, time } = splitNameTime(hm[2] ?? '')
      current = { label: (hm[1] ?? '').replace(/\s+/g, ''), name, time, rawLines: [line], startIndex: i }
    } else if (current) {
      current.rawLines.push(line)
    }
    // Lines before the first header are preamble — ignored for the outline
  }
  flush()

  if (scenes.length === 0) {
    return [{ label: '正文', name: '全文', time: '', raw: content, startIndex: 0 }]
  }
  return scenes.map((s, i) => ({ ...s, name: s.name || `场景 ${i + 1}` }))
}
export function classifyLines(content: string): ReadLine[] {
  const lines = content.split(/\r?\n/)
  const out: ReadLine[] = []
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed) {
      out.push({ kind: 'blank' })
      continue
    }
    if (/^-{3,}$/.test(trimmed)) {
      out.push({ kind: 'scene-sep' })
      continue
    }
    if (trimmed === '--') {
      out.push({ kind: 'minor-sep' })
      continue
    }
    const hm = line.match(SCENE_HEADER_RE)
    if (hm) {
      out.push({ kind: 'header', label: (hm[1] ?? '').replace(/\s+/g, ''), rest: (hm[2] ?? '').trim() })
      continue
    }
    if (OS_MONO_RE.test(line)) {
      out.push({ kind: 'os', text: line })
      continue
    }
    if (/^(场景|人物)[：:]/.test(trimmed)) {
      out.push({ kind: 'meta', text: line })
      continue
    }
    if (trimmed.startsWith('△')) {
      out.push({ kind: 'action', text: line })
      continue
    }
    if (/^[（(].*[）)]$/.test(trimmed)) {
      out.push({ kind: 'paren', text: line })
      continue
    }
    const colonIdx = line.search(/[：:]/)
    if (colonIdx > 0 && colonIdx <= 15) {
      out.push({
        kind: 'dialogue',
        name: line.slice(0, colonIdx),
        colon: line.charAt(colonIdx),
        speech: line.slice(colonIdx + 1),
      })
      continue
    }
    out.push({ kind: 'plain', text: line })
  }
  return out
}

export const DURATIONS: Array<{ value: string; label: string }> = [
  { value: '90s', label: '约90秒' },
  { value: '120s', label: '约2分钟' },
  { value: '180s', label: '约3分钟' },
  { value: '300s', label: '约5分钟' },
]
