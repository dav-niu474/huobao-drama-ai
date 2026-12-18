import { AgentType, AgentExecutionResult, AGENT_NAMES } from '../types'
import { DEFAULT_SYSTEM_PROMPTS } from '../prompts'
import { getOpenAIToolsForAgent } from '../tools/index'
import { getExecutorsForAgent, ToolExecutor } from '../tools/executors'
import { loadAgentSkill } from '../skills'
import { callLLMWithTools } from './llm'
import { getAgentConfig } from './config'
import { summarizeToolResult } from './summarize'
import type { AgentProgressCallback, ChatMessage } from './types'

// ============================================================
// Agent name mapping (imported from types)
// ============================================================

// AGENT_NAMES imported above

// ============================================================
// Main Agent Execution Function
// ============================================================

const MAX_STEPS = 20

export async function executeAgent(
  agentType: AgentType,
  episodeId: string,
  dramaId: string,
  message: string,
  onProgress?: AgentProgressCallback,
  options?: { modelOverride?: string; providerOverride?: string; userId?: string }
): Promise<AgentExecutionResult> {
  // 1. Get agent config from DB (or use defaults)
  const dbConfig = await getAgentConfig(agentType)

  const systemPrompt =
    dbConfig?.systemPrompt || DEFAULT_SYSTEM_PROMPTS[agentType]
  const model = options?.modelOverride || dbConfig?.model || undefined
  const temperature = dbConfig?.temperature ?? 0.7
  // storyboard_breaker needs much larger max_tokens because save_storyboards
  // tool call contains full storyboard JSON (imagePrompt + videoPrompt per shot).
  // ⚠️ IMPORTANT: The AgentConfig table has maxTokens @default(4096), and the
  // PATCH API creates rows with 4096 when not specified. We must NOT let a DB
  // value of 4096 override the type-specific default (e.g., 32768 for storyboard_breaker).
  // Strategy: only use DB value if it EXCEEDS the type-specific default; otherwise
  // the DB value is likely a stale/generic default and should be ignored.
  const defaultMaxTokens: Record<string, number> = {
    script_parser: 8192,
    storyboard_breaker: 32768,
    extractor: 8192,
    script_rewriter: 8192,
  }
  const typeDefault = defaultMaxTokens[agentType] ?? 4096
  // Use DB value only if it's explicitly set to a value larger than the type default
  // (i.e., the admin intentionally increased it). Otherwise, use the type default.
  const maxTokens = (dbConfig?.maxTokens && dbConfig.maxTokens > typeDefault)
    ? dbConfig.maxTokens
    : typeDefault

  console.log(`[executeAgent] agentType=${agentType}, dbMaxTokens=${dbConfig?.maxTokens}, typeDefault=${typeDefault}, finalMaxTokens=${maxTokens}`)

  // 2. Build instructions (base prompt + skill)
  const skillContent = loadAgentSkill(agentType)
  const fullSystemPrompt = skillContent
    ? `${systemPrompt}\n\n---\n## 专业技能指南\n${skillContent}`
    : systemPrompt

  // Send starting event
  onProgress?.({
    type: 'starting',
    message: `${AGENT_NAMES[agentType]} 开始工作...`,
    timestamp: Date.now(),
    agentType,
    agentName: AGENT_NAMES[agentType],
    skillLoaded: !!skillContent,
  })

  // 3. Create tool definitions and executors for this agent type
  const openAITools = getOpenAIToolsForAgent(agentType)
  const executors = getExecutorsForAgent(agentType)

  // 4. Initialize messages
  const messages: ChatMessage[] = [
    { role: 'system', content: fullSystemPrompt },
    { role: 'user', content: message },
  ]

  const toolCallResults: Array<{
    name: string
    arguments: Record<string, unknown>
    result: unknown
  }> = []

  let steps = 0
  let finalText = ''
  let consecutiveUnknownToolCalls = 0 // Dead-loop detection: count consecutive "unknown" tool calls

  // 5. Agentic execution loop
  while (steps < MAX_STEPS) {
    steps++

    onProgress?.({
      type: 'thinking',
      message: `步骤 ${steps}: Agent 正在思考...`,
      timestamp: Date.now(),
      stepNumber: steps,
    })

    const response = await callLLMWithTools(messages, openAITools, {
      model,
      provider: options?.providerOverride,
      temperature,
      maxTokens,
      userId: options?.userId,
      onProgress,
      stepNumber: steps,
    })

    const assistantMessage = response.message
    const finishReason = response.finishReason

    // CRITICAL: Detect LLM output truncation (finish_reason === 'length')
    // This happens when max_tokens is too small for the tool call arguments
    if (finishReason === 'length') {
      onProgress?.({
        type: 'tool_error',
        message: `步骤 ${steps}: LLM输出被截断（达到max_tokens=${maxTokens}限制），正在分批重试...`,
        timestamp: Date.now(),
        stepNumber: steps,
      })

      // If there were partial tool calls, report truncation to the LLM
      if (assistantMessage.tool_calls && assistantMessage.tool_calls.length > 0) {
        // Add the truncated assistant message
        messages.push({
          role: 'assistant',
          content: assistantMessage.content || null,
          tool_calls: assistantMessage.tool_calls,
        })
        // Report truncation error for each tool call
        for (const tc of assistantMessage.tool_calls) {
          messages.push({
            role: 'tool',
            content: JSON.stringify({
              error: `⚠️ 你的输出被截断了！arguments不完整导致JSON解析失败。请将save_storyboards拆分为多次调用，每次保存3-5个分镜，并设置append=true（第一次除外）。`,
            }),
            tool_call_id: tc.id,
          })
        }
        continue // Let the LLM retry with smaller batches
      }

      // No tool calls, just text was truncated
      messages.push({
        role: 'assistant',
        content: assistantMessage.content || '',
      })
      messages.push({
        role: 'user',
        content: '⚠️ 你的上一次输出被截断了（达到max_tokens限制）。请继续输出，或者减少输出量，分批保存。',
      })
      continue
    }

    // Add assistant message to conversation
    const assistantChatMsg: ChatMessage = {
      role: 'assistant',
      content: assistantMessage.content || null,
    }
    if (assistantMessage.tool_calls && assistantMessage.tool_calls.length > 0) {
      assistantChatMsg.tool_calls = assistantMessage.tool_calls
    }
    messages.push(assistantChatMsg)

    // If the LLM produced text output (alongside or without tool calls), emit it
    if (assistantMessage.content) {
      onProgress?.({
        type: 'text_output',
        message: `步骤 ${steps}: Agent 输出文本`,
        timestamp: Date.now(),
        textOutput: assistantMessage.content,
        stepNumber: steps,
      })
    }

    // Check if there are tool calls to execute
    if (
      !assistantMessage.tool_calls ||
      assistantMessage.tool_calls.length === 0
    ) {
      // No tool calls — check if the LLM should have called a tool but didn't
      // (e.g., the model doesn't support function calling, or it's generating
      // text output instead of tool calls)
      const hasToolDefinitions = openAITools.length > 0
      const isStoryboardBreaker = agentType === 'storyboard_breaker'
      const isScriptParser = agentType === 'script_parser'
      const shouldUseTools = hasToolDefinitions && (isStoryboardBreaker || isScriptParser) && steps < MAX_STEPS - 2
      const contentStr = assistantMessage.content || ''

      // If this is storyboard_breaker and it hasn't called any tools yet,
      // it might be outputting the storyboard as text instead of calling save_storyboards.
      // Nudge it to use the tool.
      if (shouldUseTools && toolCallResults.length === 0) {
        onProgress?.({
          type: 'thinking',
          message: `步骤 ${steps}: LLM未调用工具，正在引导使用工具...`,
          timestamp: Date.now(),
          stepNumber: steps,
        })
        // NOTE: Do NOT push assistant message again — it was already pushed above (line 654)
        const nudgeMessage = isScriptParser
          ? '⚠️ 你需要使用提供的工具来完成任务。请先调用 read_uploaded_text 工具读取上传的剧本文本，然后调用 save_parsed_script 工具保存解析结果。'
          : '⚠️ 你需要使用提供的工具来完成任务。请调用 save_storyboards 工具将分镜数据保存到数据库，而不是在文本中输出。如果你还没有读取上下文，请先调用 read_storyboard_context 工具。重要：请分批保存，每次3-5个镜头，使用append参数控制是否追加。'
        messages.push({
          role: 'user',
          content: nudgeMessage,
        })
        continue
      }

      // No more tool calls — we're done
      finalText = contentStr
      break
    }

    // 6. Execute each tool call
    for (const toolCall of assistantMessage.tool_calls) {
      const toolName = toolCall.function.name

      // Dead-loop detection: if tool name is "unknown", count consecutive occurrences
      if (toolName === 'unknown') {
        consecutiveUnknownToolCalls++
        if (consecutiveUnknownToolCalls >= 3) {
          // Too many consecutive unknown tool calls — break the loop
          console.error(`[executeAgent] Dead loop detected: ${consecutiveUnknownToolCalls} consecutive "unknown" tool calls. Breaking loop.`)
          onProgress?.({
            type: 'error',
            message: `检测到LLM工具调用异常（连续${consecutiveUnknownToolCalls}次工具名称为空），可能是模型不支持function calling。请尝试更换模型。`,
            timestamp: Date.now(),
            stepNumber: steps,
          })
          finalText = `⚠️ LLM工具调用异常：模型连续返回了${consecutiveUnknownToolCalls}次无效的工具调用（工具名称为空）。这通常意味着当前模型不完全支持function calling功能。建议：1) 更换为支持function calling的模型（如DeepSeek V4 Flash、GPT-4o等）；2) 检查API供应商配置是否正确。`
          // Break out of both the tool call loop and the step loop
          steps = MAX_STEPS + 1 // Force exit from while loop
          break
        }
      } else {
        consecutiveUnknownToolCalls = 0 // Reset counter on successful tool call
      }

      // Parse arguments — detect truncated JSON early
      let args: Record<string, unknown>
      try {
        args = JSON.parse(toolCall.function.arguments)
      } catch (parseErr) {
        // JSON parse failed — likely due to max_tokens truncation.
        // Give the LLM clear instructions to split into smaller batches.
        const isSaveStoryboards = toolName === 'save_storyboards'
        const parseErrorMsg = isSaveStoryboards
          ? `JSON解析失败：你的save_storyboards参数被截断了（输出超过max_tokens限制）。请将分镜拆分为多次调用，每次只保存3-5个分镜。第一次调用：save_storyboards(storyboards=[镜头1-5], append=false)，后续调用：save_storyboards(storyboards=[镜头6-10], append=true)，以此类推。解析错误: ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`
          : `JSON解析失败：${parseErr instanceof Error ? parseErr.message : String(parseErr)}. 参数可能被截断。请减少数据量或分批调用。前50字符: ${toolCall.function.arguments.slice(0, 50)}...`
        messages.push({
          role: 'tool',
          content: JSON.stringify({ error: parseErrorMsg }),
          tool_call_id: toolCall.id,
        })
        toolCallResults.push({
          name: toolName,
          arguments: {},
          result: { error: parseErrorMsg },
        })
        onProgress?.({
          type: 'tool_error',
          message: `工具 ${toolName} 参数解析失败（可能被截断），已请求LLM分批重试`,
          timestamp: Date.now(),
          stepNumber: steps,
          toolResult: { name: toolName, error: parseErrorMsg },
        })
        continue // Skip executing the tool with invalid args
      }

      // Emit tool_call event
      onProgress?.({
        type: 'tool_call',
        message: `调用工具: ${toolName}`,
        timestamp: Date.now(),
        stepNumber: steps,
        toolCall: {
          id: toolCall.id,
          name: toolName,
          arguments: args,
        },
      })

      const executor: ToolExecutor | undefined = executors[toolName]

      if (!executor) {
        // Tool not found — report error back to LLM
        const errorMsg = `Tool "${toolName}" not found. Available tools: ${Object.keys(executors).join(', ')}`
        messages.push({
          role: 'tool',
          content: JSON.stringify({ error: errorMsg }),
          tool_call_id: toolCall.id,
        })
        toolCallResults.push({
          name: toolName,
          arguments: args,
          result: { error: errorMsg },
        })

        onProgress?.({
          type: 'tool_error',
          message: `工具 ${toolName} 未找到`,
          timestamp: Date.now(),
          stepNumber: steps,
          toolResult: {
            name: toolName,
            error: errorMsg,
          },
        })
        continue
      }

      try {
        // Execute the tool with captured context
        const result = await executor(args, { episodeId, dramaId })

        messages.push({
          role: 'tool',
          content: JSON.stringify(result),
          tool_call_id: toolCall.id,
        })

        toolCallResults.push({
          name: toolName,
          arguments: args,
          result,
        })

        // Summarize result for display
        const resultSummary = summarizeToolResult(toolName, result)

        onProgress?.({
          type: 'tool_result',
          message: `工具 ${toolName} 执行成功: ${resultSummary}`,
          timestamp: Date.now(),
          stepNumber: steps,
          toolResult: {
            name: toolName,
            result,
          },
        })

        // After successful save_storyboards with append=false, instruct the LLM
        // to continue with append=true for subsequent batches
        if (toolName === 'save_storyboards' && !args.append) {
          const savedCount = (result as any)?.count || 0
          const totalExpected = 15 // rough estimate, LLM knows the actual count
          if (savedCount < totalExpected) {
            messages.push({
              role: 'user',
              content: `✅ 已保存第一批 ${savedCount} 个分镜。请继续生成剩余分镜，调用 save_storyboards 时设置 append=true 来追加保存，不要覆盖已有数据。每次保存3-5个镜头即可。`,
            })
          }
        }
      } catch (error) {
        const errorMsg =
          error instanceof Error ? error.message : String(error)

        messages.push({
          role: 'tool',
          content: JSON.stringify({ error: errorMsg }),
          tool_call_id: toolCall.id,
        })

        toolCallResults.push({
          name: toolName,
          arguments: args,
          result: { error: errorMsg },
        })

        onProgress?.({
          type: 'tool_error',
          message: `工具 ${toolName} 执行失败: ${errorMsg}`,
          timestamp: Date.now(),
          stepNumber: steps,
          toolResult: {
            name: toolName,
            error: errorMsg,
          },
        })
      }
    }

    // Continue the loop — LLM will see tool results and decide next action
  }

  // If we hit max steps without a final text, use the last assistant message
  if (!finalText && steps >= MAX_STEPS) {
    finalText = '达到最大执行步骤数，Agent执行已终止。'
  }

  // Check if storyboard_breaker completed without actually saving
  if (agentType === 'storyboard_breaker') {
    const saveResult = toolCallResults.find(
      (r) => r.name === 'save_storyboards' && !(r.result as Record<string, unknown>)?.error
    )
    if (!saveResult) {
      finalText = '⚠️ 分镜拆解完成但未成功保存到数据库。' + finalText
    }
  }

  // Check if script_parser completed without saving parsed result
  if (agentType === 'script_parser') {
    const saveResult = toolCallResults.find(
      (r) => r.name === 'save_parsed_script' && !(r.result as Record<string, unknown>)?.error
    )
    if (!saveResult) {
      finalText = '⚠️ 剧本解析完成但未成功输出解析结果。' + finalText
    }
  }

  // NOTE: Do NOT emit 'completed' here — the stream route does that
  // with full result data. Duplicate events confuse the frontend.

  return {
    text: finalText,
    toolCalls: toolCallResults,
    steps,
  }
}
