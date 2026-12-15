import { describe, expect, it } from 'vitest'
import { ROLE_PERMISSIONS, canCreateProject, canUseAiGeneration, getPermissions } from '@/lib/permissions'

describe('permissions', () => {
  it('defines all supported roles', () => expect(Object.keys(ROLE_PERMISSIONS)).toEqual(['free', 'pro', 'admin']))
  it('falls back unknown roles to free', () => expect(getPermissions('unknown')).toEqual(ROLE_PERMISSIONS.free))
  it('allows free users below project limit', () => expect(canCreateProject('free', 2)).toBe(true))
  it('blocks free users at project limit', () => expect(canCreateProject('free', 3)).toBe(false))
  it('allows unlimited project roles even at high counts', () => {
    expect(canCreateProject('pro', 999)).toBe(true)
    expect(canCreateProject('admin', 999)).toBe(true)
  })
  it('enforces free daily generation limit', () => {
    expect(canUseAiGeneration('free', 19)).toBe(true)
    expect(canUseAiGeneration('free', 20)).toBe(false)
  })
  it('allows unlimited generation roles', () => expect(canUseAiGeneration('pro', 100000)).toBe(true))
  it('exposes admin capabilities', () => {
    expect(getPermissions('admin')).toMatchObject({ canExport: true, canManageUsers: true, canAccessAllProjects: true })
  })
})
