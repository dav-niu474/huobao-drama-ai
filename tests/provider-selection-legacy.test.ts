import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  userFindFirst: vi.fn(),
  userFindMany: vi.fn(),
  userFindUnique: vi.fn(),
  aiFindFirst: vi.fn(),
  aiFindMany: vi.fn(),
  aiFindUnique: vi.fn(),
}))

vi.mock('@/lib/db', () => ({
  db: {
    userProvider: { findFirst: mocks.userFindFirst, findMany: mocks.userFindMany, findUnique: mocks.userFindUnique },
    aiProvider: { findFirst: mocks.aiFindFirst, findMany: mocks.aiFindMany, findUnique: mocks.aiFindUnique },
  },
}))

import { getProviderForUserSelection } from '@/lib/ai-config/providers'

describe('legacy bare model provider resolution', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.userFindFirst.mockResolvedValue(null)
    mocks.userFindUnique.mockResolvedValue(null)
    mocks.userFindMany.mockResolvedValue([])
    mocks.aiFindFirst.mockResolvedValue(null)
    mocks.aiFindMany.mockResolvedValue([])
    mocks.aiFindUnique.mockResolvedValue(null)
  })

  it('resolves a bare image model to its keyed supplier stored on the llm row', async () => {
    const supplier = {
      category: 'llm', provider: 'custom-supplier', name: 'My supplier',
      apiKey: 'secret-key', baseUrl: 'https://supplier.example/v1', model: 'text-model',
      models: JSON.stringify([{ id: 'image-model-x', enabled: true, capabilities: ['image'] }]),
    }
    mocks.userFindMany.mockResolvedValue([supplier])

    const provider = await getProviderForUserSelection('image', { model: 'image-model-x' }, 'user-1')

    expect(provider).toMatchObject({
      category: 'image', provider: 'custom-supplier', name: 'My supplier',
      apiKey: 'secret-key', baseUrl: 'https://supplier.example/v1', model: 'image-model-x',
    })
  })

  it('rejects an unknown bare model instead of routing it through the builtin provider', async () => {
    await expect(getProviderForUserSelection('image', { model: 'unknown-model-x' }, 'user-1'))
      .rejects.toThrow(/无法确认模型「unknown-model-x」所属供应商/)
  })
})
