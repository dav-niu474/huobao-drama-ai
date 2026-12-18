import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aiClient, friendlyUpstreamError, isTransientAiError } from '@/lib/ai-config'
import { executeAgent } from '@/lib/agents/factory'

const { provider, dbMock } = vi.hoisted(() => ({
  provider: {
    category: 'llm', provider: 'openai', name: 'Test provider',
    apiKey: 'test-api-key', baseUrl: 'https://upstream.example/v1',
    model: 'test-model', isActive: true,
  },
  dbMock: {
    aiProvider: { findFirst: vi.fn() },
    agentConfig: { findUnique: vi.fn() },
    storyboard: { findUnique: vi.fn(), update: vi.fn() },
  },
}))

vi.mock('@/lib/db', () => ({ db: dbMock }))
vi.mock('@/lib/agents/tools/index', () => ({ getOpenAIToolsForAgent: () => [] }))
vi.mock('@/lib/agents/tools/executors', () => ({ getExecutorsForAgent: () => ({}) }))
vi.mock('@/lib/agents/skills', () => ({ loadAgentSkill: () => null }))

const errorCases = [
  { status: 401, text: '{"error":"invalid_api_key"}', message: 'AI 供应商认证失败 (HTTP 401)：请检查 API Key 是否正确配置：{"error":"invalid_api_key"}' },
  { status: 403, text: 'Forbidden', message: 'AI 调用失败 (HTTP 403)：Forbidden' },
  { status: 403, text: '{"error":"quota exceeded"}', message: '供应商额度不足 (HTTP 403)：{"error":"quota exceeded"}' },
  { status: 400, text: '{"error":{"message":"Invalid aspect ratio","code":"invalid_argument"}}', message: 'AI 调用失败 (HTTP 400)：{"error":{"message":"Invalid aspect ratio","code":"invalid_argument"}}' },
  { status: 404, text: '{"error":{"message":"upstream route not found"}}', message: '模型不可用 (HTTP 404)：请在设置中切换其他模型' },
  { status: 410, text: 'Model retired', message: '模型不可用 (HTTP 410)：请在设置中切换其他模型' },
  { status: 400, text: '{"error":{"code":"model_not_found"}}', message: '模型不可用 (HTTP 400)：请在设置中切换其他模型' },
  { status: 422, text: '{"error":{"code":"MODEL_NOT_EXIST"}}', message: '模型不可用 (HTTP 422)：请在设置中切换其他模型' },
  { status: 400, text: 'The model `test-model` does not exist', message: '模型不可用 (HTTP 400)：请在设置中切换其他模型' },
  { status: 400, text: 'Model "test-model" not found', message: '模型不可用 (HTTP 400)：请在设置中切换其他模型' },
  { status: 400, text: '模型不存在', message: '模型不可用 (HTTP 400)：请在设置中切换其他模型' },
  { status: 400, text: '{"error":{"code":"ResourcePoolNoMatchingBinding","message":"No matching resource pool"}}', message: '当前模型未开通或资源池未绑定 (HTTP 400)：请在设置中切换模型或供应商' },
  { status: 412, text: '{"error":{"status":"FAILED_PRECONDITION"}}', message: '当前模型未开通或资源池未绑定 (HTTP 412)：请在设置中切换模型或供应商' },
  { status: 400, text: 'failed_precondition', message: '当前模型未开通或资源池未绑定 (HTTP 400)：请在设置中切换模型或供应商' },
  { status: 429, text: 'Too many requests', message: '上游繁忙或队列已满 (HTTP 429)：请稍后重试' },
  { status: 400, text: '{"error":{"code":"queue_full"}}', message: '上游繁忙或队列已满 (HTTP 400)：请稍后重试' },
  { status: 422, text: '{"error":{"code":"VIDEO_QUEUE_FULL"}}', message: '上游繁忙或队列已满 (HTTP 422)：请稍后重试' },
  { status: 503, text: '<html>Maintenance</html>', message: '上游服务暂时不可用 (HTTP 503)：请稍后重试' },
] as const

describe('friendlyUpstreamError', () => {
  it.each(errorCases)('maps HTTP $status / $text to an actionable message', ({ status, text, message }) => {
    expect(friendlyUpstreamError(status, text)).toBe(message)
  })

  it.each([400, 422, 500, 502])('preserves HTTP %i and unknown response text', (status) => {
    const text = '{"error":{"message":"Invalid aspect ratio","code":"invalid_argument"}}'
    expect(friendlyUpstreamError(status, text)).toBe(`AI 调用失败 (HTTP ${status})：${text}`)
  })

  it('limits unknown response text to 200 characters', () => {
    const text = 'x'.repeat(200) + 'hidden-tail'
    expect(friendlyUpstreamError(400, text)).toBe(`AI 调用失败 (HTTP 400)：${'x'.repeat(200)}`)
  })

  it('handles an empty response body', () => {
    expect(friendlyUpstreamError(400, '')).toBe('AI 调用失败 (HTTP 400)：')
    expect(friendlyUpstreamError(503, '')).toBe('上游服务暂时不可用 (HTTP 503)：请稍后重试')
  })

  it('recognizes error codes beyond the fallback truncation limit', () => {
    expect(friendlyUpstreamError(400, 'x'.repeat(300) + 'ResourcePoolNoMatchingBinding'))
      .toBe('当前模型未开通或资源池未绑定 (HTTP 400)：请在设置中切换模型或供应商')
  })

  it('preserves 403 model errors and maps quota errors with upstream detail', () => {
    expect(friendlyUpstreamError(403, '{"code":"model_not_found"}'))
      .toBe('模型不可用 (HTTP 403)：请在设置中切换其他模型')
    expect(friendlyUpstreamError(403, 'token quota is not enough'))
      .toBe('供应商额度不足 (HTTP 403)：token quota is not enough')
  })

  it('keeps resource binding advice when the message also says model not found', () => {
    expect(friendlyUpstreamError(400, '{"code":"ResourcePoolNoMatchingBinding","message":"Model not found"}'))
      .toBe('当前模型未开通或资源池未绑定 (HTTP 400)：请在设置中切换模型或供应商')
  })

  it.each([429, 500, 502, 503])('keeps HTTP %i recognizable by the existing retry logic', (status) => {
    expect(isTransientAiError(new Error(friendlyUpstreamError(status, 'upstream error')))).toBe(true)
  })

  it.each([401, 403, 404, 410, 412])('does not retry permanent HTTP %i errors', (status) => {
    expect(isTransientAiError(new Error(friendlyUpstreamError(status, 'failed_precondition')))).toBe(false)
  })
})

describe('upstream HTTP errors in AI clients', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    dbMock.aiProvider.findFirst.mockResolvedValue(provider)
    dbMock.agentConfig.findUnique.mockResolvedValue(null)
    dbMock.storyboard.findUnique.mockResolvedValue({ id: 'shot-1' })
    dbMock.storyboard.update.mockResolvedValue({})
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'log').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  const clients = [
    { name: 'chatCompletion', retries: true, call: () => aiClient.chatCompletion([{ role: 'user', content: 'hello' }]) },
    { name: 'executeAgent', retries: true, call: () => executeAgent('script_rewriter', 'episode-1', 'drama-1', 'hello') },
    { name: 'generateImage', retries: true, call: () => aiClient.generateImage('a red dot') },
    { name: 'generateVideo', retries: true, call: () => aiClient.generateVideo('shot-1', 'a scene') },
    { name: 'generateTts', retries: false, call: () => aiClient.generateTts('shot-1', 'hello') },
  ]

  describe.each(clients)('$name', ({ call, retries }) => {
    it.each(errorCases)('throws the friendly message for HTTP $status / $text', async ({ status, text, message }) => {
      const fetchMock = vi.fn(async () => new Response(text, { status }))
      vi.stubGlobal('fetch', fetchMock)
      const result = call().then(() => undefined, (error: unknown) => error)
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled())
      await vi.runAllTimersAsync()
      const error = await result
      expect(error).toBeInstanceOf(Error)
      expect((error as Error).message).toBe(message)
      expect(fetchMock).toHaveBeenCalledTimes(retries && (status === 429 || status === 503) ? 4 : 1)
      expect(vi.getTimerCount()).toBe(0)
    })

    it('retains bounded diagnostics for unknown errors', async () => {
      const text = 'x'.repeat(250)
      vi.stubGlobal('fetch', vi.fn(async () => new Response(text, { status: 400 })))
      await expect(call()).rejects.toThrow(`AI 调用失败 (HTTP 400)：${text.slice(0, 200)}`)
    })

    it('handles unreadable error bodies', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => ({
        ok: false, status: 401, text: async () => { throw new Error('body read failed') },
      })))
      await expect(call()).rejects.toThrow('AI 供应商认证失败 (HTTP 401)：请检查 API Key 是否正确配置')
    })
  })
})

describe('GPT Image request and response mock regression', () => {
  beforeEach(() => {
    dbMock.aiProvider.findFirst.mockResolvedValue({ ...provider, category: 'image', model: 'gpt-image-2.6-flare' })
    dbMock.aiProvider.findMany = vi.fn().mockResolvedValue([])
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it('sends a supported aspect size without response_format and returns b64_json', async () => {
    const fetchMock = vi.fn(async () => Response.json({ data: [{ b64_json: 'mock-base64' }] }))
    vi.stubGlobal('fetch', fetchMock)

    const image = await aiClient.generateImage('a cinematic frame', undefined, { width: 1344, height: 768 })

    expect(image).toBe('mock-base64')
    const requestBody = JSON.parse(String(fetchMock.mock.calls[0][1]?.body))
    expect(requestBody).toMatchObject({ model: 'gpt-image-2.6-flare', size: '1536x1024' })
    expect(requestBody).not.toHaveProperty('response_format')
  })

  it('downloads and returns image data when the provider responds with a URL', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ data: [{ url: 'https://images.example/result.png' }] }))
      .mockResolvedValueOnce(new Response(Uint8Array.from([1, 2, 3]), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    const image = await aiClient.generateImage('a cinematic frame')

    expect(image).toBe('AQID')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[1][0]).toBe('https://images.example/result.png')
  })
})
