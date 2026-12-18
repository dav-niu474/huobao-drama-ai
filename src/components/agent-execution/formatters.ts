import type { AgentLogEntry } from './types'

export const TOOL_DISPLAY_NAMES: Record<string, string> = {
  read_episode_script: '读取剧本', save_script: '保存剧本',
  read_script_for_extraction: '读取剧本（提取）',
  read_existing_characters: '查看已有角色', read_existing_scenes: '查看已有场景',
  save_characters: '保存角色', save_scenes: '保存场景',
  read_storyboard_context: '读取分镜上下文', save_storyboards: '保存分镜',
  update_storyboard: '更新分镜', get_characters: '获取角色列表',
  list_available_voices: '浏览音色库', assign_voice: '分配音色',
  read_characters: '读取角色', read_scenes: '读取场景', read_shots: '读取镜头',
  generate_character_prompt: '生成角色提示词', generate_scene_prompt: '生成场景提示词',
  generate_grid_prompt: '生成宫格提示词',
}

export function formatTime(ms: number): string {
  const value = Math.max(0, ms)
  if (value < 1000) return Math.round(value) + 'ms'
  if (value < 60000) return (value / 1000).toFixed(1) + 's'
  const seconds = Math.floor(value / 1000)
  return Math.floor(seconds / 60) + 'm ' + seconds % 60 + 's'
}

export function oneLine(text: string): string {
  const line = stripMarkdown(text).replace(/\s+/g, ' ').trim()
  return line.length > 160 ? line.slice(0, 160) + '…' : line
}

/** Remove Markdown decoration from compact execution summaries. */
export function stripMarkdown(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/gm, ' ')
    .replace(/^\s*(?:(?:\*|_|-)\s*){3,}$/gm, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(?<!\*)\*([^*]+)\*(?!\*)|(?<!_)_([^_]+)_(?!_)/g, '$1$2')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/\|/g, ' ')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/^\s*[-+*]\s+/gm, '')
    .replace(/^\s*\d+[.)]\s+/gm, '')
}

export function isJsonText(text: string): boolean {
  const trimmed = text.trim()
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return false
  try { JSON.parse(trimmed); return true } catch { return false }
}

export function formatDetails(value: unknown): string {
  if (typeof value === 'string') return value
  if (value === undefined) return '无返回内容'
  try {
    return JSON.stringify(value, null, 2) ?? String(value)
  } catch {
    return String(value)
  }
}

export function toolSummary(entry: AgentLogEntry): string {
  if (entry.toolResult?.error) return entry.toolResult.error
  // SSE already includes a short, human-readable result summary.
  return entry.message.replace(/^工具\s+\S+\s+执行成功[:：]?\s*/, '') || '执行成功'
}

