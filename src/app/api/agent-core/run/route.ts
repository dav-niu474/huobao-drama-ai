import { NextRequest } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { getActiveProviderForUser } from '@/lib/ai-config'
import { runCrewAgent } from '@/lib/agent-core-host'
import { resolveClaudeEndpoint } from '@/lib/claude-endpoint'

export const maxDuration = 300

export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session?.user) {
    return new Response(JSON.stringify({ error: '未登录' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  let body: { agentId?: string; prompt?: string; dramaId?: string; episodeId?: string }
  try {
    body = await request.json()
  } catch {
    return new Response(JSON.stringify({ error: '请求体不是有效 JSON' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  if (!body.agentId || !body.prompt?.trim()) {
    return new Response(JSON.stringify({ error: '缺少 agentId 或 prompt' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const userId = (session.user as any).id as string
  let provider: { provider?: string; apiKey?: string; baseUrl?: string; model?: string } | null = null
  try {
    provider = await getActiveProviderForUser('llm', userId)
  } catch {
    // Provider lookup failures are represented by runCrewAgent's normal error event.
  }
  const endpoint = resolveClaudeEndpoint(provider)

  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: unknown) => {
        try { controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`)) } catch { /* client disconnected */ }
      }
      try {
        if (!endpoint.ok) {
          send({ type: 'error', error: endpoint.reason, agentId: body.agentId })
          return
        }
        for await (const event of runCrewAgent({
          agentId: body.agentId!,
          prompt: body.prompt!.trim(),
          userId,
          dramaId: body.dramaId,
          episodeId: body.episodeId,
          apiKey: endpoint.apiKey,
          baseUrl: endpoint.baseUrl,
          model: endpoint.model,
        })) send(event)
      } catch (error) {
        send({ type: 'error', error: error instanceof Error ? error.message : String(error), agentId: body.agentId })
      } finally {
        try { controller.close() } catch { /* already closed */ }
      }
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  })
}
