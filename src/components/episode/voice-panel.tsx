'use client'

import { motion } from 'framer-motion'
import { Mic, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { AgentExecutionPanel, type AgentLogEntry } from '@/components/agent-execution-panel'
import type { VoicePanelProps } from './types'
import { CharacterVoiceCards } from './voice-panel/character-voice-cards'
import { useVoicePanel } from './voice-panel/use-voice-panel'
import { VoiceLibrary } from './voice-panel/voice-library'

// ══════════════════════════════════════════════════════════════
// Main Component
// ══════════════════════════════════════════════════════════════
export function VoicePanel({
  characters,
  aiLoading,
  agentExec,
  activeStep,
  handleVoiceAssign,
  handleAssignVoice,
  handleGenerateVoiceSample,
  voiceSamples,
  generatingSample,
}: VoicePanelProps) {
  const hasVoices = characters.some((c) => c.voiceId)
  const voicePanelState = useVoicePanel({ characters, voiceSamples, generatingSample })

  // ── Empty state - no characters yet ─────────────────────────
  if (characters.length === 0 && !aiLoading) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center max-w-md"
        >
          <div className="mx-auto size-16 rounded-full bg-primary/10 flex items-center justify-center mb-5">
            <Mic className="size-8 text-primary" />
          </div>
          <h2 className="text-lg font-semibold mb-2">音色分配</h2>
          <p className="text-sm text-muted-foreground mb-6">
            请先完成角色提取，AI将为每个角色分配合适的TTS音色
          </p>
          <p className="text-xs text-muted-foreground">
            请先在「提取」步骤中完成角色提取
          </p>
        </motion.div>
      </div>
    )
  }

  // ── Loading state — show Agent Execution Panel ──────────────
  if ((aiLoading && activeStep === 'voice') || (agentExec.logs['voice_assigner']?.length ?? 0) > 0) {
    return (
      <div className="min-w-0 flex-1 overflow-y-auto p-4">
        <AgentExecutionPanel
          agentType="voice_assigner"
          agentName="音色分配师"
          isRunning={agentExec.isRunning('voice_assigner')}
          logs={(agentExec.logs['voice_assigner'] as AgentLogEntry[]) || []}
          resultText={agentExec.resultTexts['voice_assigner']}
          duration={agentExec.durations['voice_assigner']}
          error={agentExec.errors['voice_assigner']}
          lastExecutedAt={agentExec.lastExecutedAt['voice_assigner']}
        />
      </div>
    )
  }

  // ════════════════════════════════════════════════════════════
  // Main content
  // ════════════════════════════════════════════════════════════
  return (
    <div className="flex h-full min-w-0 flex-col overflow-hidden">
      {/* ── Header ── */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-border/50">
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono text-primary/80">04</span>
          <h2 className="text-sm font-semibold">音色分配</h2>
          {hasVoices && (
            <Badge className="status-completed text-[10px] px-1.5 py-0">
              已分配
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={handleVoiceAssign}
            disabled={aiLoading || characters.length === 0}
            className="amber-glow"
          >
            <Sparkles className="size-3.5" />
            AI分配音色
          </Button>
        </div>
      </div>

      <ScrollArea className="min-h-0 min-w-0 flex-1 overflow-hidden">
        <div className="min-w-0 space-y-4 p-4">
          <VoiceLibrary state={voicePanelState} />
          <CharacterVoiceCards
            characters={characters}
            voiceSamples={voiceSamples}
            generatingSample={generatingSample}
            handleGenerateVoiceSample={handleGenerateVoiceSample}
            handleAssignVoice={handleAssignVoice}
            state={voicePanelState}
          />
        </div>
      </ScrollArea>
    </div>
  )
}
