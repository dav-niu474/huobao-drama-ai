import { describe, expect, it } from 'vitest'
import { OpenAIImageAdapter } from '@/lib/adapters/image'

describe('OpenAIImageAdapter.parseGenerateResponse', () => {
  const adapter = new OpenAIImageAdapter()

  it('treats Agnes-style response (data url + task_id) as completed sync', () => {
    const result = adapter.parseGenerateResponse({
      data: [{ url: 'https://example.com/a.png', b64_json: '' }],
      task_id: 'task_123',
    })
    expect(result).toEqual({ isAsync: false, imageUrl: 'https://example.com/a.png' })
  })

  it('treats task_id-only response as async', () => {
    expect(adapter.parseGenerateResponse({ task_id: 'task_123' })).toEqual({
      isAsync: true,
      taskId: 'task_123',
    })
  })

  it('returns base64 when present', () => {
    expect(adapter.parseGenerateResponse({ data: [{ b64_json: 'abc' }] })).toEqual({
      isAsync: false,
      imageBase64: 'abc',
    })
  })
})
