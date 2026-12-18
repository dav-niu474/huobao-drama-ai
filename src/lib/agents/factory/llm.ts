import { getOpenAIToolsForAgent } from '../tools/index'
import { friendlyUpstreamError, getGenerationProvider, getProviderForUserSelection, withAiRetry } from '@/lib/ai-config'
import type { AgentProgressCallback, ChatMessage, ToolCallMessage } from './types'

// ============================================================
// LLM Call with Tool Support — STREAMING
// Uses streaming API with INACTIVITY-BASED timeout.
// Timeout resets every time a chunk is received, so long
// responses that are actively streaming won't be killed.
// Only truly stalled connections (no data for 120s) are aborted.
// Thinking content (delta.content / reasoning_content) is
// streamed to the frontend in real-time for better UX.
// ============================================================

const LLM_INACTIVITY_TIMEOUT = 120_000 // 2 min without ANY data → abort
const THINKING_STREAM_INTERVAL = 400   // Throttle thinking events to every 400ms

export async function callLLMWithTools(
  messages: ChatMessage[],
  tools: ReturnType<typeof getOpenAIToolsForAgent>,
  options: {
    model?: string
    provider?: string
    temperature?: number
    maxTokens?: number
    userId?: string
    onProgress?: AgentProgressCallback
    stepNumber?: number
  }
): Promise<{
  message: {
    role: string
    content: string | null
    tool_calls?: ToolCallMessage[]
  }
  finishReason: string
}> {
  const provider = (options.provider || options.model)
    ? await getProviderForUserSelection('llm', { provider: options.provider, model: options.model }, options.userId)
    : await getGenerationProvider('llm', options.userId)
  if (!provider) {
    throw new Error('未配置 LLM 供应商。请在设置中配置 API Key。')
  }

  // z-ai-sdk uses z-ai-web-dev-sdk instead of HTTP fetch — no API key required
  // Use non-streaming chat completions via SDK
  if (provider.provider === 'z-ai-sdk') {
    try {
      const { default: ZAI } = await import('z-ai-web-dev-sdk')
      const zai = await ZAI.create()
      const body: Record<string, unknown> = {
        model: provider.model,
        messages: messages.map((m) => ({
          role: m.role,
          content: m.content,
          ...(m.tool_calls ? { tool_calls: m.tool_calls } : {}),
          ...(m.tool_call_id ? { tool_call_id: m.tool_call_id } : {}),
        })),
        temperature: options.temperature ?? 0.7,
        max_tokens: options.maxTokens ?? 4096,
      }
      if (tools.length > 0) {
        body.tools = tools
        body.tool_choice = 'auto'
      }
      const completion = await withAiRetry(
        () => zai.chat.completions.create(body as any),
        'callLLMWithTools(z-ai-sdk)'
      )
      const choice = completion.choices?.[0]
      return {
        message: {
          role: choice?.message?.role || 'assistant',
          content: choice?.message?.content || null,
          tool_calls: choice?.message?.tool_calls as ToolCallMessage[] | undefined,
        },
        finishReason: choice?.finish_reason || 'stop',
      }
    } catch (err: any) {
      console.error('[z-ai-sdk] callLLMWithTools failed:', err.message)
      const errMsg = err.message || 'Z.ai SDK 调用失败'
      if (errMsg.includes('API key') || errMsg.includes('apiKey') || errMsg.includes('401')) {
        throw new Error('Z.ai 内置 LLM 认证失败：请检查是否安装 z-ai-web-dev-sdk 或配置其他 LLM 供应商')
      }
      throw new Error(`Z.ai LLM 调用失败: ${errMsg}`)
    }
  }

  const body: Record<string, unknown> = {
    model: provider.model,
    messages: messages.map((m) => ({
      role: m.role,
      content: m.content,
      ...(m.tool_calls ? { tool_calls: m.tool_calls } : {}),
      ...(m.tool_call_id ? { tool_call_id: m.tool_call_id } : {}),
    })),
    temperature: options.temperature ?? 0.7,
    max_tokens: options.maxTokens ?? 4096,
    stream: true, // ← CRITICAL: Use streaming to prevent timeouts
  }

  // Add tools if provided
  if (tools.length > 0) {
    body.tools = tools
    body.tool_choice = 'auto'
  }

  const url = provider.baseUrl.endsWith('/chat/completions')
    ? provider.baseUrl
    : `${provider.baseUrl.replace(/\/$/, '')}/chat/completions`

  // Build headers — OpenRouter requires additional headers for app identification
  const headers: Record<string, string> = {
    Authorization: `Bearer ${provider.apiKey}`,
    'Content-Type': 'application/json',
  }
  if (provider.provider === 'openrouter') {
    headers['HTTP-Referer'] = 'https://starstage-drama-ai.vercel.app'
    headers['X-Title'] = 'AI Drama Creator'
  }

  // Create AbortController with inactivity-based timeout
  // Timeout resets every time we receive ANY data from the stream
  // ⚠️ 每次重连都重新 arm 一个全新的 controller/signal，避免上一次尝试
  // 被中止后，新尝试拿到已 aborted 的 signal 立即失败。
  let controller = new AbortController()
  let inactivityTimer: ReturnType<typeof setTimeout> | undefined
  const armInactivityGuard = () => {
    controller = new AbortController()
    clearTimeout(inactivityTimer)
    inactivityTimer = setTimeout(() => {
      console.warn(`[callLLMWithTools] Inactivity timeout (${LLM_INACTIVITY_TIMEOUT / 1000}s) — aborting`)
      controller.abort()
    }, LLM_INACTIVITY_TIMEOUT)
  }

  const resetInactivityTimer = () => {
    clearTimeout(inactivityTimer)
    inactivityTimer = setTimeout(() => {
      console.warn(`[callLLMWithTools] Inactivity timeout (${LLM_INACTIVITY_TIMEOUT / 1000}s) — aborting`)
      controller.abort()
    }, LLM_INACTIVITY_TIMEOUT)
  }

  // Throttled thinking stream — only emit events every THINKING_STREAM_INTERVAL
  let lastThinkingEmitTime = 0
  let pendingThinkingContent = ''
  let thinkingEmitTimer: ReturnType<typeof setTimeout> | null = null

  const emitThinkingStream = (content: string) => {
    pendingThinkingContent = content
    const now = Date.now()
    if (now - lastThinkingEmitTime >= THINKING_STREAM_INTERVAL) {
      // Enough time has passed — emit immediately
      lastThinkingEmitTime = now
      options.onProgress?.({
        type: 'thinking',
        message: pendingThinkingContent,
        timestamp: now,
        stepNumber: options.stepNumber,
      })
      pendingThinkingContent = ''
      if (thinkingEmitTimer) {
        clearTimeout(thinkingEmitTimer)
        thinkingEmitTimer = null
      }
    } else if (!thinkingEmitTimer) {
      // Schedule a delayed emit to ensure the last chunk is sent
      thinkingEmitTimer = setTimeout(() => {
        if (pendingThinkingContent) {
          lastThinkingEmitTime = Date.now()
          options.onProgress?.({
            type: 'thinking',
            message: pendingThinkingContent,
            timestamp: Date.now(),
            stepNumber: options.stepNumber,
          })
          pendingThinkingContent = ''
        }
        thinkingEmitTimer = null
      }, THINKING_STREAM_INTERVAL)
    }
  }

  // Flush any remaining thinking content
  const flushThinkingStream = () => {
    if (thinkingEmitTimer) {
      clearTimeout(thinkingEmitTimer)
      thinkingEmitTimer = null
    }
    if (pendingThinkingContent) {
      options.onProgress?.({
        type: 'thinking',
        message: pendingThinkingContent,
        timestamp: Date.now(),
        stepNumber: options.stepNumber,
      })
      pendingThinkingContent = ''
    }
  }

  // Initial connection — retried on transient errors (429/5xx/network jitter).
  // 每次尝试都重新 arm inactivity guard（全新 signal）。
  // 一旦流开始返回数据，后续失败不再重试（重试会导致已发出的流式事件重复）。
  const openStream = async (): Promise<Response> => {
    armInactivityGuard()
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    })

    if (!res.ok) {
      const text = await res.text().catch(() => 'Unknown error')

      const friendlyError = friendlyUpstreamError(res.status, text)

      console.error(`[callLLMWithTools] ${friendlyError}`, { status: res.status, url: provider.baseUrl, model: provider.model })
      throw new Error(friendlyError)
    }

    if (!res.body) {
      throw new Error('LLM API returned no body')
    }

    return res
  }

  try {
    const res = await withAiRetry(openStream, 'callLLMWithTools')

    // ── Stream reading + tool call assembly ──
    const reader = res.body!.getReader()
    const decoder = new TextDecoder()

    let content = ''
    let reasoningContent = ''
    let finishReason = ''
    const toolCallsMap = new Map<number, { id: string; name: string; arguments: string }>()

    let buffer = ''
    let chunksReceived = 0

    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      // Reset inactivity timer on every chunk received
      resetInactivityTimer()
      chunksReceived++

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''

      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed || !trimmed.startsWith('data: ')) continue

        const data = trimmed.slice(6)
        if (data === '[DONE]') continue

        try {
          const chunk = JSON.parse(data)
          const choice = chunk.choices?.[0]
          if (!choice) continue

          const delta = choice.delta

          // Accumulate and stream reasoning_content (DeepSeek R1, etc.)
          if (delta?.reasoning_content) {
            reasoningContent += delta.reasoning_content
            emitThinkingStream(reasoningContent)
          }

          // Accumulate and stream text content as thinking
          if (delta?.content) {
            content += delta.content
            // Stream content as thinking events so user sees the LLM's
            // thought process in real-time (especially for storyboard_breaker)
            emitThinkingStream(content)
          }

          // Accumulate tool calls (OpenAI standard format: delta.tool_calls)
          if (delta?.tool_calls) {
            for (const tc of delta.tool_calls) {
              const idx = tc.index ?? 0
              if (!toolCallsMap.has(idx)) {
                toolCallsMap.set(idx, {
                  id: tc.id || '',
                  name: tc.function?.name || '',
                  arguments: '',
                })
              }
              const existing = toolCallsMap.get(idx)!
              if (tc.id) existing.id = tc.id
              if (tc.function?.name) existing.name = tc.function.name
              if (tc.function?.arguments) existing.arguments += tc.function.arguments
            }
          }

          // Handle old OpenAI format: delta.function_call (singular)
          // Some providers (e.g., older SenseNova) use this instead of tool_calls
          if (delta?.function_call) {
            const fc = delta.function_call
            const idx = 0 // old format only supports one function call
            if (!toolCallsMap.has(idx)) {
              toolCallsMap.set(idx, {
                id: '',
                name: fc.name || '',
                arguments: fc.arguments || '',
              })
            } else {
              const existing = toolCallsMap.get(idx)!
              if (fc.name) existing.name = fc.name
              if (fc.arguments) existing.arguments += fc.arguments
            }
          }

          // Handle non-standard format: some providers put tool call in choice itself
          // (not in delta, but in the choice-level tool_calls or function_call)
          if (!delta?.tool_calls && !delta?.function_call && choice.tool_calls) {
            for (let i = 0; i < choice.tool_calls.length; i++) {
              const tc = choice.tool_calls[i]
              const idx = tc.index ?? i  // Use loop index as fallback to avoid collision
              if (!toolCallsMap.has(idx)) {
                toolCallsMap.set(idx, {
                  id: tc.id || '',
                  name: tc.function?.name || '',
                  arguments: tc.function?.arguments || '',
                })
              } else {
                const existing = toolCallsMap.get(idx)!
                if (tc.id) existing.id = tc.id
                if (tc.function?.name) existing.name = tc.function.name
                if (tc.function?.arguments) existing.arguments += tc.function.arguments
              }
            }
          }

          // Capture finish reason
          if (choice.finish_reason) {
            finishReason = choice.finish_reason
          }
        } catch {
          // Ignore JSON parse errors on individual chunks
        }
      }
    }

    // Flush any remaining thinking content
    flushThinkingStream()

    // Clear timers
    clearTimeout(inactivityTimer)
    if (thinkingEmitTimer) clearTimeout(thinkingEmitTimer)

    console.log(`[callLLMWithTools] Stream completed: ${chunksReceived} chunks, content=${content.length}chars, reasoning=${reasoningContent.length}chars, toolCalls=${toolCallsMap.size}, finish=${finishReason}, max_tokens=${options.maxTokens}`)

    // Log each tool call's argument length for debugging truncation issues
    for (const [idx, tc] of toolCallsMap) {
      console.log(`[callLLMWithTools] Tool[${idx}]: name=${tc.name}, argsLen=${tc.arguments.length}, id=${tc.id}`)
    }

    // ── Non-streaming fallback when tool call parsing fails ──
    // If streaming didn't properly capture tool call names (some providers
    // don't stream tool calls correctly), retry with a non-streaming request
    const hasEmptyToolNames = [...toolCallsMap.values()].some(tc => !tc.name && tc.arguments)
    const hasToolCallsWithNoNameOrArgs = [...toolCallsMap.values()].some(tc => !tc.name && !tc.arguments)
    // Also check: if content looks like it might contain a tool call attempt
    // (e.g., the LLM output the tool call as text instead of proper format)
    const toolNames = tools.map(t => t.function?.name).filter(Boolean)
    const contentLooksLikeToolCall = content && !toolCallsMap.size &&
      toolNames.some(name => content.includes(name!))

    if ((hasEmptyToolNames || hasToolCallsWithNoNameOrArgs || contentLooksLikeToolCall) && tools.length > 0) {
      console.warn(`[callLLMWithTools] Streaming tool call parsing failed (emptyNames=${hasEmptyToolNames}, noNameNoArgs=${hasToolCallsWithNoNameOrArgs}, contentLikeToolCall=${contentLooksLikeToolCall}), retrying with non-streaming request`)
      try {
        const nonStreamRes = await fetch(url, {
          method: 'POST',
          headers,
          body: JSON.stringify({ ...body, stream: false }),
          signal: AbortSignal.timeout(180_000), // 3 min timeout for non-streaming
        })
        if (nonStreamRes.ok) {
          const nonStreamData = await nonStreamRes.json()
          const nsChoice = nonStreamData.choices?.[0]
          if (nsChoice) {
            // Override content and finish reason from non-streaming response
            if (nsChoice.message?.content) content = nsChoice.message.content
            if (nsChoice.finish_reason) finishReason = nsChoice.finish_reason
            // Clear and rebuild tool calls from non-streaming response
            if (nsChoice.message?.tool_calls?.length) {
              toolCallsMap.clear()
              for (const tc of nsChoice.message.tool_calls) {
                toolCallsMap.set(toolCallsMap.size, {
                  id: tc.id || '',
                  name: tc.function?.name || '',
                  arguments: tc.function?.arguments || '',
                })
              }
              console.log(`[callLLMWithTools] Non-streaming fallback succeeded: ${toolCallsMap.size} tool calls recovered`)
            } else if (nsChoice.message?.function_call) {
              // Old format: single function_call
              toolCallsMap.clear()
              toolCallsMap.set(0, {
                id: '',
                name: nsChoice.message.function_call.name || '',
                arguments: nsChoice.message.function_call.arguments || '',
              })
              console.log(`[callLLMWithTools] Non-streaming fallback (function_call format): name=${nsChoice.message.function_call.name}`)
            } else if (nsChoice.message?.content) {
              // LLM output text instead of calling tools — this is fine,
              // the agentic loop will handle it (nudge logic)
              console.log(`[callLLMWithTools] Non-streaming response is text-only (no tool calls) — content=${nsChoice.message.content.slice(0, 100)}...`)
            }
          }
        } else {
          console.warn(`[callLLMWithTools] Non-streaming fallback failed: ${nonStreamRes.status}`)
        }
      } catch (nsErr) {
        console.warn(`[callLLMWithTools] Non-streaming fallback error: ${nsErr instanceof Error ? nsErr.message : String(nsErr)}`)
      }
    }

    // Assemble final message
    const toolCalls: ToolCallMessage[] = []
    for (const [idx, tc] of toolCallsMap) {
      // Some LLM providers don't send tool_call id in the first chunk,
      // or send it as empty string. Generate a fallback id if missing.
      const toolCallId = tc.id || `tool_call_${idx}_${Date.now()}`
      const toolCallName = tc.name || 'unknown'
      console.log(`[callLLMWithTools] Tool[${idx}]: name=${tc.name}, id=${tc.id}, argsLen=${tc.arguments.length}, fallbackId=${toolCallId}`)
      toolCalls.push({
        id: toolCallId,
        type: 'function',
        function: {
          name: toolCallName,
          arguments: tc.arguments || '{}',
        },
      })
    }

    return {
      message: {
        role: 'assistant',
        content: content || null,
        ...(toolCalls.length > 0 ? { tool_calls: toolCalls } : {}),
      },
      finishReason: finishReason || 'stop',
    }
  } catch (error) {
    clearTimeout(inactivityTimer)
    if (thinkingEmitTimer) clearTimeout(thinkingEmitTimer)

    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error(`LLM API调用超时（${LLM_INACTIVITY_TIMEOUT / 1000}秒内无数据返回），模型可能已停止响应。请尝试使用更快的模型或减少单次数据量。`)
    }
    throw error
  }
}
