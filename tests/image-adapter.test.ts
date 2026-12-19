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


describe('OpenAIImageAdapter.buildGenerateRequest', () => {
  const adapter = new OpenAIImageAdapter()
  const config = { baseUrl: 'https://grooroute.com', apiKey: 'test-key', model: 'gpt-image-2.6-flare' }

  it.each([
    ['1024x1024', '1024x1024'],
    ['1344x768', '1536x1024'],
    ['768x1344', '1024x1536'],
    ['auto', 'auto'],
  ])('maps GPT Image size %s to a supported size', (requestedSize, expectedSize) => {
    const request = adapter.buildGenerateRequest(config, { prompt: 'test', size: requestedSize })
    expect(request.url).toBe('https://grooroute.com/v1/images/generations')
    expect(request.body).toMatchObject({ model: config.model, size: expectedSize })
    expect(request.body).not.toHaveProperty('response_format')
  })

  it('keeps response_format compatibility for non GPT Image models', () => {
    const request = adapter.buildGenerateRequest({ ...config, model: 'dall-e-3' }, { prompt: 'test' })
    expect(request.body).toMatchObject({ response_format: 'url', size: '1024x1024' })
  })

  it('maps quality only for GPT Image and never sends response_format there', () => {
    const high = adapter.buildGenerateRequest(config, { prompt: 'test', quality: 'high' })
    expect(high.body).toMatchObject({ quality: 'high' })
    expect(high.body).not.toHaveProperty('response_format')
    const standard = adapter.buildGenerateRequest(config, { prompt: 'test', quality: 'standard' })
    expect(standard.body).toMatchObject({ quality: 'medium' })
    expect(standard.body).not.toHaveProperty('response_format')
    const legacy = adapter.buildGenerateRequest({ ...config, model: 'dall-e-3' }, { prompt: 'test', quality: 'high' })
    expect(legacy.body).not.toHaveProperty('quality')
  })
})
