import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const source = [
  'src/components/episode-workspace.tsx',
  'src/components/episode-workspace/types.ts',
  'src/components/episode-workspace/top-bar.tsx',
  'src/components/episode-workspace/main-tab-content.tsx',
  'src/components/episode-workspace/use-episode-workspace.ts',
].map((f) => readFileSync(f, 'utf8')).join('\n')

describe('episode workspace information architecture', () => {
  it('keeps only production workflow tabs', () => {
    expect(source).toContain("export type MainTab = 'script' | 'settings' | 'storyboard' | 'studio' | 'film'")
    expect(source).toContain("{ key: 'script', label: '剧本'")
    expect(source).toContain("{ key: 'settings', label: '设定'")
    expect(source).toContain("{ key: 'storyboard', label: '分镜'")
    expect(source).toContain("{ key: 'studio', label: '画布'")
    expect(source).toContain("{ key: 'film', label: '短片'")
    expect(source).not.toContain("label: '剧组Agent'")
    expect(source).not.toContain("label: '演员市场'")
    expect(source).not.toContain("from '@/components/actor-market-panel'")
  })

  it('opens AgentCorePanel from a closed right-side sheet', () => {
    expect(source).toContain('const [agentOpen, setAgentOpen] = useState(false)')
    expect(source).toContain('<Sheet open={agentOpen} onOpenChange={setAgentOpen}>')
    expect(source).toContain('<SheetContent side="right"')
    expect(source).toContain('<Bot className="size-3.5" />')
    expect(source).toContain('<AgentCorePanel dramaId={selectedDramaId ?? undefined} episodeId={selectedEpisodeId ?? undefined} />')
    expect(source).not.toContain("if (mainTab === 'agent')")
    expect(source).not.toContain("if (mainTab === 'market')")
  })
})
