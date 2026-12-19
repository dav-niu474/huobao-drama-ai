import { describe, expect, it, vi } from 'vitest'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('@/components/image-cost-confirm', () => ({ requestImageGenerationOptions: vi.fn() }))

import { CharImagesPanel } from '@/components/episode/char-images-panel'

const baseProps = {
  dramaId: 'd1',
  episodeId: 'e1',
  aiLoading: false,
  generatingCharImg: null,
  batchProgress: null,
  uploadingField: null,
  copiedField: null,
  handleGenerateCharSheet: async () => {},
  handleGenerateCharImage: async () => {},
  handleUpload: async () => {},
  handleCopy: async () => {},
}

function imgSrcs(html: string) {
  return [...html.matchAll(/<img[^>]+src="([^"]+)"/g)].map((m) => m[1])
}

describe('character card render (legacy data shape)', () => {
  it('legacy without sheet: empty state, legacy collapsed, no extra generation entries', () => {
    const html = renderToStaticMarkup(React.createElement(CharImagesPanel, {
      ...baseProps,
      characters: [{
        id: 'c1', name: '阿珍', role: 'protagonist', appearance: '长黑发，米色长裙', personality: '', voiceStyle: '温柔',
        sheetImageUrl: null, imageUrl: 'main.png', frontImageUrl: 'front.png', sideImageUrl: 'side.png', backImageUrl: 'back.png',
        lockedReferenceImage: null,
      } as never],
    }))
    expect(imgSrcs(html)).toEqual([])
    expect(html).toContain('暂无设定图')
    expect(html).toContain('存量图片（4）')
    expect(html).toContain('生成设定图')
    expect(html).toContain('高清头像（可选 +1张）')
    expect(html).not.toContain('候选生成')
    expect(html).not.toContain('>三视图<')
    expect(html).not.toContain('>主图<')
  })

  it('with sheet: hero is the sheet only', () => {
    const html = renderToStaticMarkup(React.createElement(CharImagesPanel, {
      ...baseProps,
      characters: [{
        id: 'c1', name: '阿珍', role: 'protagonist', appearance: '长黑发，米色长裙', personality: '', voiceStyle: '温柔',
        sheetImageUrl: 'sheet.png', imageUrl: 'main.png', frontImageUrl: 'front.png', sideImageUrl: 'side.png', backImageUrl: 'back.png',
        lockedReferenceImage: null,
      } as never],
    }))
    expect(imgSrcs(html)).toEqual(['sheet.png'])
    expect(html).toContain('存量图片（4）')
    expect(html).toContain('重新生成设定图')
  })

  it('empty character: no images, empty state with generate affordance', () => {
    const html = renderToStaticMarkup(React.createElement(CharImagesPanel, {
      ...baseProps,
      characters: [{
        id: 'c1', name: '阿珍', role: 'protagonist', appearance: '', personality: '', voiceStyle: '',
        sheetImageUrl: null, imageUrl: null, frontImageUrl: null, sideImageUrl: null, backImageUrl: null,
        lockedReferenceImage: null,
      } as never],
    }))
    expect(imgSrcs(html)).toEqual([])
    expect(html).toContain('暂无设定图')
    expect(html).toContain('生成设定图')
  })
})
