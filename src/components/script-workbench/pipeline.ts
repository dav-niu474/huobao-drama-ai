import { FileUp, Play, Settings } from 'lucide-react'

export type TabKey = 'source' | 'config' | 'scripts'

export const PIPELINE_STEPS = [
  { key: 'source', label: '上传小说', icon: FileUp },
  { key: 'config', label: '生成配置', icon: Settings },
  { key: 'scripts', label: '剧本列表', icon: Play },
] as const
