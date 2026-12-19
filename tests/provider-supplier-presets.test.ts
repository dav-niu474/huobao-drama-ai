import { describe, expect, it } from 'vitest'
import { SUPPLIER_PRESETS } from '../src/lib/provider-presets'

describe('supplier presets', () => {
  it('defines GrooRoute as OpenAI compatible with the requested endpoint', () => {
    const preset = SUPPLIER_PRESETS.find(item => item.provider === 'grooroute')
    expect(preset).toMatchObject({ protocol: 'openai', defaultBaseUrl: 'https://grooroute.com/v1', signupUrl: 'https://grooroute.com/sign-up?aff=2OTo' })
    expect(preset).not.toHaveProperty('models')
    expect(SUPPLIER_PRESETS.filter(item => item.provider === 'anthropic')).toHaveLength(1)
    expect(SUPPLIER_PRESETS.filter(item => item.provider === 'grooroute')).toHaveLength(1)
  })
})

import { readFileSync } from 'node:fs'

describe('provider sign-up entry', () => {
  it('maps the register button to the GrooRoute invite link in a new tab', () => {
    const detail = readFileSync('src/components/settings/provider-detail.tsx', 'utf8')
    const list = readFileSync('src/components/settings/provider-list-panel.tsx', 'utf8')
    const readme = readFileSync('README.md', 'utf8')
    expect(detail).toContain('注册获取 API Key')
    expect(detail).toContain('href={supplierPreset.signupUrl}')
    expect(detail).toContain('target="_blank"')
    expect(detail).toContain('rel="noopener noreferrer"')
    expect(list).toContain('href={preset.signupUrl}')
    expect(readme).toContain('https://grooroute.com/sign-up?aff=2OTo')
    // No fabricated sign-up links for other presets
    expect(SUPPLIER_PRESETS.filter(item => item.signupUrl).map(item => item.provider)).toEqual(['grooroute'])
  })
})
