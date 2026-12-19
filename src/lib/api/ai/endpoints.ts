import { request } from '../client'
import type { Episode, Character, Scene, Storyboard } from '../../store'
import type { AiCategory } from '../types'

export const aiEndpoints = {
    rewriteScript: (episodeId: string, prompt?: string) =>
      request<{ episode: Episode; scriptContent?: string }>(`/api/ai/rewrite-script`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ episodeId, prompt }),
      }),

    extract: (episodeId: string, dramaId: string) =>
      request<{ characters: Character[]; scenes: Scene[] }>(
        '/api/ai/extract',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ episodeId, dramaId }),
        }
      ),

    extractEvents: (dramaId: string, chapterRange?: { start: number; end: number }) =>
      request<{ events: Array<{ chapter: string; characters: string; event: string; mainline: string; density: string; estimatedDuration: string; emotion: string }> }>(
        '/api/ai/extract-events',
        { method: 'POST', body: JSON.stringify({ dramaId, chapterRange }) }
      ),

    // Extract structured assets (characters / scenes / props) from an
    // episode's scriptContent using the asset_extractor agent, and save
    // the new assets to the database (deduplicated against existing ones).
    extractAssets: (episodeId: string) =>
      request<{ success: boolean; extracted: number; created: { characters: number; scenes: number; props: number }; deduplicated: number }>(
        '/api/ai/extract-assets',
        { method: 'POST', body: JSON.stringify({ episodeId }) }
      ),

    generateStoryboard: (episodeId: string) =>
      request<{ storyboards: Storyboard[] }>(
        '/api/ai/generate-storyboard',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ episodeId }),
        }
      ),

    // Generate a structured storyboard table (each segment ≤ 15s)
    // from an episode's scriptContent, referencing existing characters /
    // scenes / props by ID. Returns the table as a markdown string for
    // the frontend to display / store locally.
    generateStoryboardTable: (episodeId: string) =>
      request<{ success: boolean; storyboardTable: string; assetCount: { characters: number; scenes: number; props: number } }>(
        '/api/ai/generate-storyboard-table',
        { method: 'POST', body: JSON.stringify({ episodeId }) }
      ),

    generateCharacterSheet: (characterId: string, style?: string, referenceImages?: string[]) =>
      request<{ sheet: any; sheetImageUrl: string; candidates: Array<{ candidateIndex: number; imageUrl: string; selected: boolean }> }>('/api/ai/generate-character-sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ characterId, style, referenceImages }),
      }),

    generateImage: (prompt: string, size?: string, episodeId?: string, dialogueChar?: string, sceneLocation?: string, storyboardId?: string) =>
      request<{ imageUrl: string; prompt: string }>('/api/ai/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, size, episodeId, dialogueChar, sceneLocation, storyboardId }),
      }),

    generateCharacterImage: (characterId: string, style?: string, prompt?: string, quality?: 'standard' | 'high') =>
      request<{ character: Character; imageUrl: string }>(
        '/api/ai/generate-character-image',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ characterId, style, prompt, quality }),
        }
      ),

    generateCharacterCandidates: (characterId: string, count = 1, style?: string, prompt?: string, quality?: 'standard' | 'high') =>
      request<{
        status: 'completed' | 'processing'
        generationGroup: string
        characterId: string
        count: number
        prompt: string
        size: string
        candidates: Array<{ candidateIndex: number; imageUrl: string; selected: boolean }>
        tasks: Array<{ candidateIndex: number; taskId: string; generationId: string }>
        failures: Array<{ candidateIndex: number; error: string }>
      }>('/api/ai/generate-character-candidates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ characterId, count, style, prompt, quality }),
      }),

    characterImageVersions: (characterId: string) =>
      request<{ versions: Array<{ id: string; purpose: string; imageUrl: string; previewUrl: string; size: string | null; width: number | null; height: number | null; prompt: string | null; referenceImages: string[]; generationGroup: string | null; candidateIndex: number; isSelected: boolean; createdAt: string }> }>(
        `/api/characters/${characterId}/image-versions`
      ),

    selectCharacterImageVersion: (characterId: string, versionId: string) =>
      request<{ version: { id: string; imageUrl: string; isSelected: boolean }; character: Character }>(
        `/api/characters/${characterId}/image-versions`,
        { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ versionId }) }
      ),

    generateVideo: (
      storyboardId: string,
      prompt?: string,
      firstFrameUrl?: string
    ) =>
      request<{ storyboard: Storyboard }>('/api/ai/generate-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storyboardId, prompt, firstFrameUrl }),
      }),

    generateSceneImage: (sceneId: string, style?: string, prompt?: string, quality?: 'standard' | 'high') =>
      request<{ scene: Scene; imageUrl: string }>('/api/ai/generate-scene-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sceneId, style, prompt, quality }),
      }),

    // SSE stream for extract with progress
    extractStream: (
      episodeId: string,
      dramaId: string,
      onProgress: (data: { step: string; message: string; progress: number; detail?: unknown }) => void,
    ): Promise<{ characters: Character[]; scenes: Scene[] }> => {
      return new Promise((resolve, reject) => {
        fetch('/api/ai/extract-stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ episodeId, dramaId }),
        }).then(async (res) => {
          if (!res.ok) {
            const text = await res.text().catch(() => 'Unknown error')
            reject(new Error(`API ${res.status}: ${text}`))
            return
          }

          const reader = res.body?.getReader()
          if (!reader) {
            reject(new Error('No readable stream'))
            return
          }

          const decoder = new TextDecoder()
          let buffer = ''
          let lastResult: { characters: Character[]; scenes: Scene[] } | null = null

          while (true) {
            const { done, value } = await reader.read()
            if (done) break

            buffer += decoder.decode(value, { stream: true })
            const lines = buffer.split('\n')
            buffer = lines.pop() || ''

            for (const line of lines) {
              if (line.startsWith('data: ')) {
                try {
                  const data = JSON.parse(line.slice(6))
                  if (data.step === 'error') {
                    reject(new Error(data.message))
                    return
                  }
                  if (data.step === 'completed') {
                    lastResult = data.result
                  }
                  onProgress(data)
                } catch {
                  // ignore parse errors
                }
              }
            }
          }

          if (lastResult) {
            resolve(lastResult)
          } else {
            reject(new Error('Stream ended without result'))
          }
        }).catch(reject)
      })
    },

    // SSE stream for storyboard generation with progress
    generateStoryboardStream: (
      episodeId: string,
      onProgress: (data: { step: string; message: string; progress: number; detail?: unknown }) => void,
    ): Promise<{ storyboards: Storyboard[] }> => {
      return new Promise((resolve, reject) => {
        fetch('/api/ai/generate-storyboard-stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ episodeId }),
        }).then(async (res) => {
          if (!res.ok) {
            const text = await res.text().catch(() => 'Unknown error')
            reject(new Error(`API ${res.status}: ${text}`))
            return
          }

          const reader = res.body?.getReader()
          if (!reader) {
            reject(new Error('No readable stream'))
            return
          }

          const decoder = new TextDecoder()
          let buffer = ''
          let lastResult: { storyboards: Storyboard[] } | null = null

          while (true) {
            const { done, value } = await reader.read()
            if (done) break

            buffer += decoder.decode(value, { stream: true })
            const lines = buffer.split('\n')
            buffer = lines.pop() || ''

            for (const line of lines) {
              if (line.startsWith('data: ')) {
                try {
                  const data = JSON.parse(line.slice(6))
                  if (data.step === 'error') {
                    reject(new Error(data.message))
                    return
                  }
                  if (data.step === 'completed') {
                    lastResult = data.result
                  }
                  onProgress(data)
                } catch {
                  // ignore parse errors
                }
              }
            }
          }

          if (lastResult) {
            resolve(lastResult)
          } else {
            reject(new Error('Stream ended without result'))
          }
        }).catch(reject)
      })
    },

    generateTts: (storyboardId: string, text?: string, voiceId?: string) =>
      request<{ storyboard: Storyboard }>('/api/ai/generate-tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storyboardId, text, voiceId }),
      }),

    // Polish storyboard image+video prompts for a specific video model / mode
    polishStoryboardPrompts: (episodeId: string, videoModel?: string, mode?: 'multi-reference' | 'first-last-frame' | 'single-image' | 'text-only') =>
      request<{ success: boolean; updated: number; mode: string; storyboards: Array<{ id: string; imagePrompt: string; videoPrompt: string }> }>(
        '/api/ai/polish-storyboard-prompts',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ episodeId, videoModel, mode }),
        }
      ),

    // List available voices from TTS providers
    listVoices: (provider?: string, language?: string) => {
      const params = new URLSearchParams()
      if (provider) params.set('provider', provider)
      if (language) params.set('language', language)
      const qs = params.toString()
      return request<{
        voices: Array<{ id: string; name: string; provider: string; language?: string; description?: string; gender?: string }>
        activeProvider: string | null
        activeModel: string | null
      }>(`/api/ai/voices${qs ? `?${qs}` : ''}`)
    },

    // Generate a voice sample for a character
    generateVoiceSample: (characterId: string, voiceId: string, text?: string) =>
      request<{
        audioUrl: string
        voiceId: string
        text: string
        characterName: string | null
      }>('/api/ai/voice-sample', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ characterId, voiceId, text }),
      }),

    pollStatus: (category: 'image' | 'video', taskId: string, dramaId?: string) =>
      request<{
        status: 'pending' | 'processing' | 'completed' | 'failed' | 'unsupported'
        imageBase64?: string
        videoUrl?: string
        error?: string
      }>('/api/ai/poll-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, taskId, dramaId }),
      }),

    // Lock character style for consistency
    lockCharacterStyle: (characterId: string, appearanceIndex?: number) =>
      request<{
        success: boolean
        character: {
          id: string
          name: string
          styleLock: boolean
          lockedReferenceImage: string | null
          visualFingerprint: Record<string, string>
        }
      }>('/api/ai/lock-character-style', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ characterId, appearanceIndex }),
      }),

    // Unlock character style
    unlockCharacterStyle: (characterId: string) =>
      request<{
        success: boolean
        character: { id: string; name: string; styleLock: boolean; lockedReferenceImage: string | null }
      }>('/api/ai/lock-character-style', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ characterId }),
      }),

    // Lock scene style for consistency
    lockSceneStyle: (sceneId: string) =>
      request<{
        success: boolean
        scene: { id: string; location: string; styleLock: boolean; lockedReferenceImage: string | null }
      }>('/api/ai/lock-scene-style', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sceneId }),
      }),

    // Unlock scene style
    unlockSceneStyle: (sceneId: string) =>
      request<{
        success: boolean
        scene: { id: string; location: string; styleLock: boolean; lockedReferenceImage: string | null }
      }>('/api/ai/lock-scene-style', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sceneId }),
      }),

    testConnection: (category?: AiCategory, model?: string, providerOpts?: {
      provider?: string
      apiKey?: string
      baseUrl?: string
    }) =>
      request<{
        success: boolean
        provider?: string
        model?: string
        error?: string
        responsePreview?: string
        latency?: number
      }>('/api/ai/test-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: category || 'llm',
          model,
          ...(providerOpts || {}),
        }),
      }),

    // Get active models for each AI category
    getActiveModels: () =>
      request<Record<string, { provider: string; model: string; name: string } | null>>(
        '/api/ai/active-models'
      ),
}
