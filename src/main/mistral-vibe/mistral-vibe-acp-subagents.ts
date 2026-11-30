import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import type { AcpSubagentUpdate } from '../acp/acp-dialects/acp-dialect'
import type { ToolCallUpdate } from '../acp/generated/acp-protocol.generated'

const subagentMeta = lazyZodSchema(() =>
  z.object({
    effect_kind: z.literal('subagent'),
    child_session_id: z.string().min(1),
    agent: z.string().nullish(),
    task: z.string().nullish(),
    response: z.string().nullish(),
    tool_name: z.string().nullish()
  })
)

export function mistralVibeToolSubagents(update: ToolCallUpdate): AcpSubagentUpdate[] {
  const parsed = subagentMeta.safeParse(update._meta)
  if (!parsed.success) {
    return []
  }
  const { child_session_id: id, task, agent, response, tool_name: toolName } = parsed.data
  const label = task?.trim().split('\n')[0]?.slice(0, 120) || agent?.trim()
  const reply = response?.trim()
  // The spawn call completes when Vibe starts the child, before its turn finishes.
  const state =
    update.status === 'failed'
      ? 'failed'
      : update.status === 'completed' && toolName !== 'agents.spawn' && reply
        ? 'completed'
        : 'working'
  return [{ id, state, ...(label ? { label } : {}), ...(reply ? { reply } : {}) }]
}
