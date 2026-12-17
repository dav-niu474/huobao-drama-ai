import { describe, expect, it } from 'vitest'
import { activeNavForView, NAV_ITEMS } from '../src/lib/app-nav'

describe('app navigation', () => {
  it('keeps the five global items in product order', () => {
    expect(NAV_ITEMS.map(({ id }) => id)).toEqual(['projects', 'assets', 'actors', 'crew', 'settings'])
  })

  it('maps project workflow views to projects', () => {
    for (const view of ['projects', 'project-detail', 'script-workbench', 'asset-workbench', 'episode-workspace', 'series', 'marketplace'] as const) {
      expect(activeNavForView(view)).toBe('projects')
    }
  })

  it('maps global views to their navigation item', () => {
    expect(activeNavForView('asset-library')).toBe('assets')
    expect(activeNavForView('actors')).toBe('actors')
    expect(activeNavForView('crew')).toBe('crew')
    expect(activeNavForView('settings')).toBe('settings')
  })
})
