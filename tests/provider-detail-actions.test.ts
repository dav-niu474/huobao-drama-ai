import { describe, expect, it } from 'vitest'
import { providerDetailActions } from '../src/lib/provider-detail-actions'

describe('provider detail actions', () => {
  const base = { baseUrl: 'https://example.test/v1', custom: false }
  it('allows save, test and discovery with a new key and no models', () => {
    expect(providerDetailActions({...base, hasKey:true, configured:false})).toMatchObject({canSave:true,canTest:true,canDiscover:true})
  })
  it('blocks actions without a key and explains how to proceed', () => {
    const a = providerDetailActions({...base, hasKey:false, configured:false})
    expect(a).toMatchObject({canSave:false,canTest:false,canDiscover:false})
    expect(a.hint).toContain('填 API Key')
  })
  it('allows saved config actions while requiring a new key to discover', () => {
    const a = providerDetailActions({...base, hasKey:false, configured:true})
    expect(a).toMatchObject({canSave:true,canTest:true,canDiscover:false})
    expect(a.hint).toContain('重新填 Key')
  })
  it('requires custom base URL', () => {
    expect(providerDetailActions({hasKey:true,configured:false,baseUrl:'',custom:true}).canSave).toBe(false)
    expect(providerDetailActions({hasKey:true,configured:false,baseUrl:'https://example.test',custom:true}).canSave).toBe(true)
    expect(providerDetailActions({hasKey:true,configured:false,baseUrl:' ',custom:false}).hint).toContain('Base URL')
  })
  it('disables the matching action while it is in progress', () => {
    expect(providerDetailActions({...base,hasKey:true,configured:false,saving:true}).canSave).toBe(false)
    expect(providerDetailActions({...base,hasKey:true,configured:false,testing:true}).canTest).toBe(false)
    expect(providerDetailActions({...base,hasKey:true,configured:false,discovering:true}).canDiscover).toBe(false)
  })
})
