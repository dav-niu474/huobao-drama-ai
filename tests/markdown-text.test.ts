import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { jsx } from 'react/jsx-runtime'
import { MarkdownText } from '@/components/markdown-text'

describe('MarkdownText', () => {
  it('renders compact GFM structures without enabling raw HTML', () => {
    const html = renderToStaticMarkup(jsx(MarkdownText, { children: '## 角色\n\n| 名称 | 场景 |\n| --- | --- |\n| **林** | 夜店 |\n\n- 已提取' }))
    expect(html).toContain('<h2')
    expect(html).toContain('<table')
    expect(html).toContain('overflow-x-auto')
    expect(html).toContain('<strong')
    expect(html).toContain('<ul')
  })

  it('allows only http and https links and does not render raw HTML', () => {
    const html = renderToStaticMarkup(jsx(MarkdownText, { children: '[safe](https://example.com) [unsafe](javascript:alert(1))\n\n<img src=x onerror=alert(1) />' }))
    expect(html).toContain('href="https://example.com" target="_blank" rel="noreferrer"')
    expect(html).not.toContain('href="javascript:')
    expect(html).not.toContain('<img')
  })
})
