import { describe, expect, it } from 'vitest'
import { SUPPLIER_PRESETS } from '../src/lib/provider-presets'

describe('supplier presets', () => {
  it('defines GrooRoute as OpenAI compatible with the requested endpoint', () => {
    const preset = SUPPLIER_PRESETS.find(item => item.provider === 'grooroute')
    expect(preset).toMatchObject({ protocol: 'openai', defaultBaseUrl: 'https://grooroute.com/v1' })
    expect(preset).not.toHaveProperty('models')
    expect(SUPPLIER_PRESETS.filter(item => item.provider === 'anthropic')).toHaveLength(1)
    expect(SUPPLIER_PRESETS.filter(item => item.provider === 'grooroute')).toHaveLength(1)
  })
})
