import { useState, useEffect, useCallback, useRef } from 'react'
import { api } from '@/lib/api'
import type { VoicePanelProps } from '../types'
import { genderMatch, type VoiceEntry } from './voice-utils'

type VoicePanelInput = Pick<VoicePanelProps, 'characters' | 'voiceSamples' | 'generatingSample'>

export function useVoicePanel({ characters, voiceSamples, generatingSample }: VoicePanelInput) {
  // Voice catalog state
  const [voices, setVoices] = useState<VoiceEntry[]>([])
  const [voicesLoading, setVoicesLoading] = useState(false)
  const [expandedChar, setExpandedChar] = useState<string | null>(null)
  const [voiceFilter, setVoiceFilter] = useState<'all' | 'male' | 'female'>('all')
  const [voiceSearch, setVoiceSearch] = useState('')
  const [activeProvider, setActiveProvider] = useState<string | null>(null)

  // Audio playback state for library preview
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current = null
      }
    }
  }, [])

  // Load voice catalog
  useEffect(() => {
    if (characters.length > 0) {
      setVoicesLoading(true)
      api.ai
        .listVoices(undefined, 'zh')
        .then((result) => {
          setVoices(result.voices)
          setActiveProvider(result.activeProvider)
        })
        .catch((err) => {
          console.error('Failed to load voices:', err)
        })
        .finally(() => {
          setVoicesLoading(false)
        })
    }
  }, [characters.length])

  // Build a set of currently assigned voice IDs (for highlight)
  const assignedVoiceIds = new Set(
    characters.filter((c) => c.voiceId).map((c) => c.voiceId!)
  )

  // Filter voices by gender + search
  const filteredVoices = voices.filter((v) => {
    if (voiceFilter !== 'all' && v.gender !== voiceFilter) return false
    if (voiceSearch.trim()) {
      const q = voiceSearch.toLowerCase()
      return (
        v.name.toLowerCase().includes(q) ||
        (v.description || '').toLowerCase().includes(q) ||
        (v.provider || '').toLowerCase().includes(q)
      )
    }
    return true
  })

  // Get recommended voices for a character (also apply search)
  const getRecommendedVoices = useCallback(
    (charGender: string) => {
      return voices.filter((v) => {
        if (!genderMatch(v.gender, charGender)) return false
        // Don't apply global search in character-specific list
        return true
      })
    },
    [voices]
  )

  // Track sample audio URLs by voiceId (separate from character samples)
  const [voicePreviewUrls, setVoicePreviewUrls] = useState<Record<string, string>>({})
  const [previewLoading, setPreviewLoading] = useState<string | null>(null)

  // ── Preview handler for voice library ───────────────────────
  const handlePreviewVoice = useCallback(
    async (voiceId: string) => {
      // Stop currently playing
      if (playingVoiceId === voiceId) {
        audioRef.current?.pause()
        audioRef.current = null
        setPlayingVoiceId(null)
        return
      }

      // Stop any existing audio
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current = null
      }

      // Check if we already have a preview URL for this voiceId
      if (voicePreviewUrls[voiceId]) {
        const audio = new Audio(voicePreviewUrls[voiceId])
        audio.onended = () => setPlayingVoiceId(null)
        audio.onerror = () => setPlayingVoiceId(null)
        audio.play().catch(() => setPlayingVoiceId(null))
        audioRef.current = audio
        setPlayingVoiceId(voiceId)
        return
      }

      // Also check voiceSamples map (character-based samples)
      const charWithSample = characters.find(
        (c) => c.voiceId === voiceId && voiceSamples[c.id]
      )
      if (charWithSample && voiceSamples[charWithSample.id]) {
        const audio = new Audio(voiceSamples[charWithSample.id])
        audio.onended = () => setPlayingVoiceId(null)
        audio.onerror = () => setPlayingVoiceId(null)
        audio.play().catch(() => setPlayingVoiceId(null))
        audioRef.current = audio
        setPlayingVoiceId(voiceId)
        return
      }

      // Generate a new preview sample via the voice-sample API
      setPreviewLoading(voiceId)
      try {
        const result = await api.ai.generateVoiceSample('', voiceId)
        if (!result.audioUrl) {
          console.error('Voice preview: no audio URL returned')
          return
        }
        // Cache the preview URL by voiceId
        setVoicePreviewUrls((prev) => ({ ...prev, [voiceId]: result.audioUrl }))
        // Play the generated audio
        const audio = new Audio(result.audioUrl)
        audio.onended = () => setPlayingVoiceId(null)
        audio.onerror = (e) => {
          console.error('Voice preview audio error:', e)
          setPlayingVoiceId(null)
        }
        await audio.play()
        audioRef.current = audio
        setPlayingVoiceId(voiceId)
      } catch (err) {
        console.error('Voice preview failed:', err)
        setPlayingVoiceId(null)
      } finally {
        setPreviewLoading(null)
      }
    },
    [playingVoiceId, characters, voiceSamples, voicePreviewUrls]
  )

  // ── Check if a voice sample audio is available in voiceSamples ──
  const isVoiceSampleAvailable = useCallback(
    (voiceId: string) => {
      return characters.some(
        (c) => c.voiceId === voiceId && voiceSamples[c.id]
      )
    },
    [characters, voiceSamples]
  )

  // ── Check if generating sample for a specific voice ─────────
  const isGeneratingForVoice = useCallback(
    (voiceId: string) => {
      if (!generatingSample) return false
      // generatingSample is characterId — check if any char with this voiceId is generating
      return characters.some(
        (c) => c.id === generatingSample && c.voiceId === voiceId
      )
    },
    [generatingSample, characters]
  )

  return {
    voices,
    voicesLoading,
    expandedChar,
    setExpandedChar,
    voiceFilter,
    setVoiceFilter,
    voiceSearch,
    setVoiceSearch,
    activeProvider,
    playingVoiceId,
    voicePreviewUrls,
    previewLoading,
    assignedVoiceIds,
    filteredVoices,
    getRecommendedVoices,
    handlePreviewVoice,
    isVoiceSampleAvailable,
    isGeneratingForVoice,
  }
}

export type VoicePanelState = ReturnType<typeof useVoicePanel>
