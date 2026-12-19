import { describe, expect, it, vi } from 'vitest'
import { collectCitedStoryboardReferences, buildAssetRefs, buildConsistencyPrompt } from '@/lib/reference-collector'

const { mocks } = vi.hoisted(() => ({ mocks: { character: vi.fn(), scene: vi.fn(), prop: vi.fn() } }))
vi.mock('@/lib/db', () => ({ db: { character: { findMany: mocks.character }, scene: { findMany: mocks.scene }, prop: { findMany: mocks.prop } } }))

describe('cited storyboard references', () => {
  it('collects only cited assets, prefers locked anchors, and includes prop bible text and version', async () => {
    mocks.character.mockResolvedValue([{ id: 'c1', name: '林', styleLock: true, lockedReferenceImage: 'locked.png', sheetImageUrl: 'sheet.png', appearance: '旧描述', bibleVersion: 3, bible: JSON.stringify({ face: '圆脸', anchorWords: ['银发'], taboos: '不戴帽' }), appearances: [] }])
    mocks.scene.mockResolvedValue([{ id: 's1', location: '仓库', description: '旧场景', imageUrl: 'scene.png', bibleVersion: 2, bible: '{}' }])
    mocks.prop.mockResolvedValue([{ id: 'p1', name: '钥匙', description: '黄铜钥匙', imageUrl: 'prop.png', bibleVersion: 4, bible: JSON.stringify({ type: '黄铜钥匙', signatureDetails: '红绳' }) }])
    const refs = await collectCitedStoryboardReferences({ dramaId: 'd1', characterIds: ['c1'], sceneId: 's1', propIds: ['p1'] })
    expect(refs.characterImages).toHaveLength(1)
    expect(refs.characterImages[0].imageUrl).toBe('locked.png')
    expect(refs.characterImages[0].anchorText).toContain('银发')
    expect(refs.propImages[0].anchorText).toContain('红绳')
    expect(buildAssetRefs(refs)).toMatchObject({ c1: 3, s1: 2, p1: 4 })
    expect(buildConsistencyPrompt('动作', refs)).toContain('钥匙')
    expect(mocks.character).toHaveBeenCalledWith(expect.objectContaining({ where: { id: { in: ['c1'] }, dramaId: 'd1' } }))
  })
})

import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { PropImagesPanel, propReferenceNotice } from '@/components/episode/prop-images-panel'

vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))

const baseProp = {
  id: 'p1', dramaId: 'd1', name: '古董怀表', category: '信物',
  description: '黄铜怀表，表盖刻梅花纹', imagePrompt: null, imageUrl: null,
  sheetImageUrl: null, lockedReferenceImage: null, styleLock: false,
  bible: '{}', bibleVersion: 0, assetId: null, createdAt: '', updatedAt: '',
}

function renderPanel(props: unknown[]) {
  return renderToStaticMarkup(React.createElement(PropImagesPanel, {
    props: props as never[], aiLoading: false, uploadingField: null,
    handleUpload: async () => {}, onRefresh: async () => {}, dramaId: 'd1', episodeId: 'e1',
  }))
}

describe('prop images panel (设定页道具卡)', () => {
  it('legacy prop without bible/sheet: completeness badge, complete-bible, generate button, clean empty state', () => {
    const html = renderPanel([baseProp])
    expect(html).toContain('古董怀表')
    expect(html).toContain('圣经 0%')
    expect(html).toContain('一键补全圣经')
    expect(html).toContain('生成道具设定图')
    expect(html).toContain('暂无设定图')
    expect(html).toContain('上传参考图（上传即锁定）')
    expect(html).not.toContain('<img')
  })

  it('sheet prop renders exactly one sheet image (no collage) plus locked reference badge', () => {
    const html = renderPanel([{
      ...baseProp,
      sheetImageUrl: '/api/files/prop-sheet.png',
      imageUrl: '/api/files/prop-sheet.png',
      lockedReferenceImage: '/api/files/prop-ref.png',
      styleLock: true,
      bibleVersion: 2,
      bible: JSON.stringify({
        type: '民国黄铜怀表', materials: '黄铜表壳玻璃表蒙', scale: '掌心大小五厘米',
        palette: '做旧黄铜金配深棕', eraWear: '边缘氧化发暗',
        signatureDetails: '表盖刻梅花纹', taboos: '不得出现电子屏幕',
      }),
    }])
    expect(html.match(/<img[^>]*prop-sheet\.png/g)).toHaveLength(1) // 单张设定图，不拼贴
    expect(html).toContain('已锁定 · 生成作参考输入')
    expect(html).toContain('圣经 100% · 就绪 · v2')
    expect(html).toContain('重新生成道具设定图')
  })

  it('cost notice states reference lock status for locked/unlocked/none, always 1 image', () => {
    expect(propReferenceNotice({ ...baseProp, styleLock: true, lockedReferenceImage: '/api/files/r.png' } as never))
      .toContain('已锁定参考图')
    expect(propReferenceNotice({ ...baseProp, styleLock: false, lockedReferenceImage: '/api/files/r.png' } as never))
      .toContain('未锁定')
    expect(propReferenceNotice(baseProp as never)).toContain('未上传参考图')
    expect(propReferenceNotice(baseProp as never)).toContain('1 张')
  })
})
