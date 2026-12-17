import type { AppView } from './store'

export const NAV_ITEMS = [
  { id: 'projects', label: '项目', description: '剧列表、新建与项目管理' },
  { id: 'assets', label: '资产库', description: '角色、场景、道具与声音素材' },
  { id: 'actors', label: 'AI演员', description: '演员建模、定妆照与市场' },
  { id: 'crew', label: '剧组', description: 'Agent 配置与运行记录' },
  { id: 'settings', label: '设置', description: '供应商、模型、密钥与账号' },
] as const

export type AppNavId = (typeof NAV_ITEMS)[number]['id']

export function activeNavForView(view: AppView): AppNavId {
  switch (view) {
    case 'asset-library': return 'assets'
    case 'actors': return 'actors'
    case 'crew': return 'crew'
    case 'settings': return 'settings'
    default: return 'projects'
  }
}
