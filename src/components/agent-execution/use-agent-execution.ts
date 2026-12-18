'use client'

import { useEffect, useRef, useState } from 'react'
import type { AgentLogEntry } from './types'

export function useAgentExecution(episodeId?: string) {
  const [logs, setLogs] = useState<Record<string, AgentLogEntry[]>>({})
  const [runningAgents, setRunningAgents] = useState<Set<string>>(new Set())
  const [resultTexts, setResultTexts] = useState<Record<string, string>>({})
  const [durations, setDurations] = useState<Record<string, number>>({})
  const [errors, setErrors] = useState<Record<string, string | null>>({})
  const [lastExecutedAt, setLastExecutedAt] = useState<Record<string, number>>({})
  const [hydratedEpisodeId, setHydratedEpisodeId] = useState<string | null>(null)
  const idCounter = useRef(0)

  useEffect(() => {
    if (!episodeId) return
    const restoredLogs: Record<string, AgentLogEntry[]> = {}
    const restoredResults: Record<string, string> = {}
    const restoredDurations: Record<string, number> = {}
    const restoredErrors: Record<string, string | null> = {}
    const restoredTimes: Record<string, number> = {}
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (!key?.startsWith(`agent-execution:${episodeId}:`)) continue
        const agentType = key.slice(`agent-execution:${episodeId}:`.length)
        const saved = JSON.parse(localStorage.getItem(key) || 'null')
        if (saved?.logs && Array.isArray(saved.logs)) {
          restoredLogs[agentType] = saved.logs
          restoredResults[agentType] = saved.resultText || ''
          restoredDurations[agentType] = saved.duration || 0
          restoredErrors[agentType] = saved.error || null
          restoredTimes[agentType] = saved.completedAt
        }
      }
    } catch { /* ignore unavailable or malformed local storage */ }
    setLogs(restoredLogs)
    setResultTexts(restoredResults)
    setDurations(restoredDurations)
    setErrors(restoredErrors)
    setLastExecutedAt(restoredTimes)
    setHydratedEpisodeId(episodeId)
  }, [episodeId])

  useEffect(() => {
    if (!episodeId || hydratedEpisodeId !== episodeId) return
    for (const [agentType, completedAt] of Object.entries(lastExecutedAt)) {
      if (runningAgents.has(agentType)) continue
      try {
        localStorage.setItem(`agent-execution:${episodeId}:${agentType}`, JSON.stringify({
          logs: logs[agentType] || [], resultText: resultTexts[agentType] || '',
          duration: durations[agentType] || 0, error: errors[agentType] || null, completedAt,
        }))
      } catch { /* ignore storage quota or privacy mode errors */ }
    }
  }, [episodeId, hydratedEpisodeId, lastExecutedAt, runningAgents, logs, resultTexts, durations, errors])

  const startAgent = async (
    agentType: string,
    episodeId: string,
    dramaId: string,
    message: string,
    options?: { model?: string }
  ): Promise<{ hadErrors: boolean; toolErrors: string[] }> => {
    // Track tool errors during execution
    const toolErrors: string[] = []
    let hadTopLevelError = false

    // Reset state for this agent
    setLogs(prev => ({ ...prev, [agentType]: [] }))
    setRunningAgents(prev => new Set(prev).add(agentType))
    setResultTexts(prev => ({ ...prev, [agentType]: '' }))
    setDurations(prev => ({ ...prev, [agentType]: 0 }))
    setErrors(prev => ({ ...prev, [agentType]: null }))

    try {
      const res = await fetch(`/api/agent/${agentType}/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ episodeId, dramaId, message, model: options?.model }),
      })

      if (!res.ok) {
        const text = await res.text().catch(() => 'Unknown error')
        setErrors(prev => ({ ...prev, [agentType]: `API ${res.status}: ${text}` }))
        setRunningAgents(prev => {
          const next = new Set(prev)
          next.delete(agentType)
          return next
        })
        return { hadErrors: true, toolErrors: [] }
      }

      const reader = res.body?.getReader()
      if (!reader) {
        setErrors(prev => ({ ...prev, [agentType]: 'No readable stream' }))
        setRunningAgents(prev => {
          const next = new Set(prev)
          next.delete(agentType)
          return next
        })
        return { hadErrors: true, toolErrors: [] }
      }

      const decoder = new TextDecoder()
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const event = JSON.parse(line.slice(6))
              const entryId = `log-${++idCounter.current}`

              const entry: AgentLogEntry = {
                id: entryId,
                type: event.type || event.step || 'unknown',
                message: event.message || '',
                timestamp: event.timestamp || Date.now(),
                stepNumber: event.stepNumber,
                toolCall: event.toolCall,
                toolResult: event.toolResult,
                textOutput: event.textOutput,
                agentType: event.agentType,
                agentName: event.agentName,
                skillLoaded: event.skillLoaded,
              }

              // ── Heartbeat / Streaming thinking handling ──
              // When we receive a "thinking" event that says "仍在生成中",
              // it's a heartbeat to keep the connection alive. We UPDATE
              // the last thinking entry's message instead of adding a new one.
              // For streaming thinking (actual content), we also update the
              // last thinking entry for the same step to show real-time progress.
              if (event.type === 'thinking') {
                const isHeartbeat = event.message?.includes('仍在生成中')
                const isInitialThink = event.message?.includes('正在思考')
                
                setLogs(prev => {
                  const currentLogs = prev[agentType] || []
                  // Find the last "thinking" or "text_stream" entry for this step
                  const lastThinkingIdx = [...currentLogs]
                    .reverse()
                    .findIndex(l => 
                      (l.type === 'thinking' || l.type === 'text_stream') && 
                      l.stepNumber === event.stepNumber
                    )

                  if (lastThinkingIdx !== -1) {
                    const realIdx = currentLogs.length - 1 - lastThinkingIdx
                    const existing = currentLogs[realIdx]
                    // Update the existing thinking entry:
                    // - For heartbeat: just update the message
                    // - For streaming content: update message and mark as streaming
                    const updated = [...currentLogs]
                    updated[realIdx] = { 
                      ...existing, 
                      message: event.message,
                      // If it's actual content (not heartbeat/initial), mark as streaming
                      isStreamingThinking: !isHeartbeat && !isInitialThink,
                      type: isHeartbeat ? existing.type : 'thinking',
                    }
                    return { ...prev, [agentType]: updated }
                  }
                  // No previous thinking found, add as new entry
                  return { ...prev, [agentType]: [...currentLogs, entry] }
                })
                // Don't process further — it's a thinking update
                continue
              }

              // Handle backward compatibility with old format (step field)
              if (!event.type && event.step) {
                entry.type = event.step
              }

              setLogs(prev => ({
                ...prev,
                [agentType]: [...(prev[agentType] || []), entry],
              }))

              // Handle completion
              if (entry.type === 'completed') {
                const resultText = event.textOutput || event.text || ''
                setResultTexts(prev => ({ ...prev, [agentType]: resultText }))
                if (event.duration) {
                  setDurations(prev => ({ ...prev, [agentType]: event.duration }))
                }
              }

              // Handle error
              if (entry.type === 'error') {
                setErrors(prev => ({ ...prev, [agentType]: event.message }))
                hadTopLevelError = true
              }

              // Track tool errors for caller to check
              if (entry.type === 'tool_error') {
                const errMsg = event.toolResult?.error || event.message || 'Unknown tool error'
                toolErrors.push(errMsg)
              }
            } catch {
              // ignore parse errors
            }
          }
        }
      }
    } catch (err) {
      hadTopLevelError = true
      setErrors(prev => ({
        ...prev,
        [agentType]: err instanceof Error ? err.message : String(err),
      }))
    } finally {
      setRunningAgents(prev => {
        const next = new Set(prev)
        next.delete(agentType)
        return next
      })
      const completedAt = Date.now()
      setLastExecutedAt(prev => ({ ...prev, [agentType]: completedAt }))
    }

    return { hadErrors: hadTopLevelError || toolErrors.length > 0, toolErrors }
  }

  const clearAgent = (agentType: string) => {
    setLogs(prev => {
      const next = { ...prev }
      delete next[agentType]
      return next
    })
    setResultTexts(prev => {
      const next = { ...prev }
      delete next[agentType]
      return next
    })
    setDurations(prev => {
      const next = { ...prev }
      delete next[agentType]
      return next
    })
    setErrors(prev => {
      const next = { ...prev }
      delete next[agentType]
      return next
    })
  }

  const isRunning = (agentType: string) => runningAgents.has(agentType)

  return {
    logs,
    runningAgents,
    resultTexts,
    durations,
    errors,
    lastExecutedAt,
    startAgent,
    clearAgent,
    isRunning,
  }
}
