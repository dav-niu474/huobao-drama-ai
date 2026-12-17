import { useMemo, useRef, useState } from 'react'
import { useToast } from '@/hooks/use-toast'
import type { EpisodeDetail } from '@/lib/store'
import { classifyLines, parseScenes } from './script-parser'
import type { ChatMessage } from './types'

export function useScriptStudio({ episode, scriptContent }: { episode: EpisodeDetail | null; scriptContent: string }) {
  const { toast } = useToast()

  // ── View state ───────────────────────────────────────────
  const [mode, setMode] = useState<'read' | 'edit'>('read')
  const [activeScene, setActiveScene] = useState(0)

  // ── Empty-state generate form ────────────────────────────
  const [duration, setDuration] = useState('120s')
  const [instruction, setInstruction] = useState('')

  // ── Footer chat ──────────────────────────────────────────
  const [question, setQuestion] = useState('')
  const [chatting, setChatting] = useState(false)
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([])
  const [answer, setAnswer] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  // ── Regenerate ───────────────────────────────────────────
  const [lastDuration, setLastDuration] = useState('120s')

  const bodyRef = useRef<HTMLDivElement | null>(null)
  const sceneElRefs = useRef<Array<HTMLElement | null>>([])

  const hasScript = scriptContent.trim().length > 0
  const scenes = useMemo(() => parseScenes(scriptContent), [scriptContent])
  const readLines = useMemo(() => classifyLines(scriptContent), [scriptContent])
  const activeIdx = Math.min(activeScene, Math.max(scenes.length - 1, 0))

  // ── Scene navigation ─────────────────────────────────────
  const handleSceneClick = (idx: number) => {
    setActiveScene(idx)
    if (mode !== 'read') setMode('read')
    requestAnimationFrame(() => {
      const el = sceneElRefs.current[idx]
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  // Lightweight scroll spy: highlight the scene nearest the container top
  const handleBodyScroll = () => {
    if (mode !== 'read') return
    const container = bodyRef.current
    if (!container || scenes.length === 0) return
    const containerTop = container.getBoundingClientRect().top
    let current = 0
    for (let i = 0; i < sceneElRefs.current.length; i++) {
      const el = sceneElRefs.current[i]
      if (!el) continue
      if (el.getBoundingClientRect().top - containerTop <= 96) current = i
      else break
    }
    setActiveScene((prev) => (prev === current ? prev : current))
  }

  // ── Chat ─────────────────────────────────────────────────
  const handleAsk = async () => {
    const q = question.trim()
    if (!q || chatting || !episode) return
    setChatting(true)
    try {
      const res = await fetch(`/api/episodes/${episode.id}/script-chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q, history: chatHistory }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast({
          title: '提问失败',
          description: data?.error || `请求失败（${res.status}）`,
          variant: 'destructive',
        })
        return
      }
      const ans: string = typeof data?.answer === 'string' && data.answer ? data.answer : '（AI 未返回内容）'
      setChatHistory((prev) => [...prev, { role: 'user', content: q }, { role: 'assistant', content: ans }])
      setAnswer(ans)
      setQuestion('')
    } catch (err) {
      toast({
        title: '提问失败',
        description: err instanceof Error ? err.message : '网络异常，请稍后重试',
        variant: 'destructive',
      })
    } finally {
      setChatting(false)
    }
  }

  const handleCopyAnswer = async () => {
    if (!answer) return
    try {
      await navigator.clipboard.writeText(answer)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // clipboard unavailable — ignore
    }
  }

  return {
    mode,
    setMode,
    activeIdx,
    duration,
    setDuration,
    instruction,
    setInstruction,
    question,
    setQuestion,
    chatting,
    answer,
    setAnswer,
    copied,
    lastDuration,
    setLastDuration,
    bodyRef,
    sceneElRefs,
    hasScript,
    scenes,
    readLines,
    handleSceneClick,
    handleBodyScroll,
    handleAsk,
    handleCopyAnswer,
  }
}
