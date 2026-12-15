import { describe, expect, it } from 'vitest'
import { parseNovelFile, splitChapters } from '@/lib/novel-parser'

describe('parseNovelFile', () => {
  it('reads UTF-8 txt files', async () => {
    expect(await parseNovelFile(Buffer.from('你好'), 'story.TXT')).toBe('你好')
  })
  it('rejects unsupported extensions', async () => {
    await expect(parseNovelFile(Buffer.from('x'), 'story.pdf')).rejects.toThrow('Unsupported file type: .pdf')
  })
  it('reports missing extension as unsupported', async () => {
    await expect(parseNovelFile(Buffer.from('x'), 'story')).rejects.toThrow('Unsupported file type: .story')
  })
})

describe('novel-parser splitChapters', () => {
  it('returns empty for blank text', () => expect(splitChapters(' \n ')).toEqual([]))
  it('splits Chinese chapter text', () => {
    const chapters = splitChapters('第一章 开始\n甲\n第三章 继续\n乙')
    expect(chapters).toHaveLength(2)
    expect(chapters[0].content).toBe('甲')
    expect(chapters[1].title).toBe('第三章 继续')
  })
  it('does not treat ordinary short lines as chapters', () => {
    expect(splitChapters('场景1：夜晚\n人物对白')).toHaveLength(1)
  })
  it('keeps headings with empty trailing content out of results', () => {
    expect(splitChapters('第一章\n内容\n第二章\n').map((c) => c.title)).toEqual(['第一章'])
  })
  it('preserves full unmarked text as content', () => {
    const text = '标题\n第一段\n\n第二段'
    expect(splitChapters(text)[0]).toEqual({ index: 0, title: '标题', content: text })
  })
  it('supports Chinese numeral headings', () => expect(splitChapters('一、甲\nx\n二、乙\ny')).toHaveLength(2))
})
