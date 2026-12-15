import { describe, expect, it } from 'vitest'
import { splitChapters } from '@/lib/chapter-splitter'

describe('splitChapters', () => {
  it('returns no chapters for empty input', () => expect(splitChapters('')).toEqual([]))
  it('returns no chapters for whitespace input', () => expect(splitChapters('  \n\t ')).toEqual([]))
  it('splits Chinese chapter headings and trims content', () => {
    expect(splitChapters('第一章 开端\n  内容一  \n第二章 转折\n内容二')).toEqual([
      { index: 0, title: '第一章 开端', content: '内容一' },
      { index: 1, title: '第二章 转折', content: '内容二' },
    ])
  })
  it('keeps malformed greedy English heading input intact as one chapter', () => {
    const text = 'Chapter 1\nOne\nChapter 2\nTwo'
    expect(splitChapters(text)).toEqual([{ index: 0, title: 'Chapter 1', content: text }])
  })
  it('supports numeric and bracket headings', () => {
    expect(splitChapters('1. Start\nA\n2、Next\nB').length).toBe(2)
    expect(splitChapters('【上】\nA\n【下】\nB').length).toBe(2)
  })
  it('falls back to one chapter when fewer than two headings exist', () => {
    expect(splitChapters('第一章\n只有一章')).toEqual([{ index: 0, title: '第一章', content: '第一章\n只有一章' }])
  })
  it('uses a shortened title for a long unmarked document', () => {
    const text = '这是一个非常非常非常非常非常非常非常非常非常非常长的标题长度足够超过四十个字符所以应该被截断\n正文'
    expect(splitChapters(text)[0].title.endsWith('...')).toBe(true)
  })
})
