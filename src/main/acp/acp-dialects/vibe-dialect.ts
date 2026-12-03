import { z } from 'zod'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import type { SessionConfigSelectOption } from '../generated/acp-protocol.generated'
import { acpErrorDataWords } from '../transport/acp-errors'
import type { AcpAgentError } from '../transport/acp-errors'
import { mistralVibeToolSubagents } from '../../mistral-vibe/mistral-vibe-acp-subagents'
import { approvalNameFromToolCall, approvalRequestPresentation } from './acp-approval-presentation'
import type {
  AcpAdvertisedEfforts,
  AcpDialect,
  AcpRequestPresentation,
  AcpTurnEnding
} from './acp-dialect'

const APPROVAL_NAME = /^Requesting (?:approval|permission) to (.+)$/iu

// vibe-acp 3.1.x sends no content on the permission tool call, so fall back to its title or the
// tool name it puts in toolCallId; the action line is used when a build does send content.
const approvalRequest = (method: string, params: unknown): AcpRequestPresentation | undefined =>
  approvalRequestPresentation(
    method,
    params,
    (request) =>
      approvalNameFromToolCall(APPROVAL_NAME, request) ??
      request.toolCall.title ??
      request.toolCall.toolCallId
  )

// JSON-RPC's reserved cancel code marks a cancelled turn. The message text is not trusted: the
// agent child controls it, and a provider failure that merely mentions "cancel" stays an error.
const CANCELLED_ERROR_CODE = -32800

function promptFailure(
  error: AcpAgentError,
  _at: number
): Pick<AcpTurnEnding, 'stopReason' | 'usageLimit' | 'providerFailure'> | undefined {
  if (error.code === CANCELLED_ERROR_CODE) {
    return { stopReason: 'cancelled' }
  }
  return undefined
}

const modelChoiceMetaSchema = lazyZodSchema(() =>
  z.looseObject({ thinking_levels: z.array(z.string()) })
)

// vibe-acp 3.2+ lists each model's thinking levels on its model choice; labels match its own menu.
function modelChoiceEfforts(choice: SessionConfigSelectOption): AcpAdvertisedEfforts | undefined {
  const meta = modelChoiceMetaSchema.safeParse(choice._meta)
  return meta.success
    ? {
        efforts: meta.data.thinking_levels.map((value) => ({
          value,
          label: value.charAt(0).toUpperCase() + value.slice(1)
        }))
      }
    : undefined
}

export const VIBE_ACP_DIALECT: AcpDialect = {
  clientCapabilities: { elicitation: { form: {} } },
  request: approvalRequest,
  promptFailure,
  // vibe-acp 3.1.x gives its thinking select the category `thinking`.
  effortConfigId: 'thinking',
  modelChoiceEfforts,
  toolSubagents: mistralVibeToolSubagents,
  compactionReply(text) {
    const detail = text.trim()
    return detail === 'No conversation history to compact yet.'
      ? { outcome: 'skipped', detail }
      : undefined
  },
  compactionUpdate(update) {
    if (
      update.sessionUpdate === 'tool_call' &&
      update.title === 'Compacting conversation history...' &&
      update.status === 'in_progress'
    ) {
      return { compactionId: update.toolCallId, status: 'in_progress' }
    }
    if (update.sessionUpdate === 'tool_call_update') {
      if (update.title === 'Compacted conversation history' && update.status === 'completed') {
        return { compactionId: update.toolCallId, status: 'completed' }
      }
      if (update.title === 'Compaction failed' && update.status === 'failed') {
        return {
          compactionId: update.toolCallId,
          status: 'failed',
          error: typeof update.rawOutput === 'string' ? update.rawOutput : undefined
        }
      }
    }
    return undefined
  },
  sessionLost(error) {
    const detail = acpErrorDataWords(error.data) ?? error.message
    return (
      error.code === -32603 &&
      (detail === 'App server client closed' || detail === 'A turn is already running')
    )
  }
}
