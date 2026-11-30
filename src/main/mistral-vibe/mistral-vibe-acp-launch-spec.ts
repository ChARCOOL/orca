import { join } from 'node:path'
import type { AcpDialect } from '../acp/acp-dialects/acp-dialect'
import { directoryAccountBinding } from '../acp/launch/acp-account-binding'
import { deliverMistralVibeInstructions } from '../acp/launch/acp-instructions'
import type { AcpLaunchSpec } from '../acp/launch/acp-launch-contract'
import { acpErrorDataWords } from '../acp/transport/acp-errors'
import { agentSessionSetupFor } from '../../shared/agent-session/lifecycle/launch/agent-session-setup-commands'

import { mistralVibeToolSubagents } from './mistral-vibe-acp-subagents'

const MISTRAL_VIBE_ACP_DIALECT: AcpDialect = {
  clampsUnlistedEffort: true,
  effortConfigId: 'thinking',
  toolSubagents: mistralVibeToolSubagents,
  compactionReply(text) {
    const detail = text.trim()
    return detail === 'No conversation history compact yet.'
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

export const MISTRAL_VIBE_LAUNCH_SPEC: AcpLaunchSpec = {
  agent: 'mistral-vibe',
  command: 'vibe-acp',
  args: () => [],
  env: {},
  dialect: MISTRAL_VIBE_ACP_DIALECT,
  loginCommand: agentSessionSetupFor('mistral-vibe')?.loginCommand ?? [],
  account: directoryAccountBinding('VIBE_HOME', (homePath) => join(homePath, '.vibe')),
  installDirectories: ({ homePath }) => [join(homePath, '.local', 'bin')],
  minimumVersions: ['3.1.5'],
  permissionModeConfig: {
    values: {
      ask: 'ask',
      'accept-edits': 'accept-edits',
      auto: 'smart-approve',
      'full-access': 'auto-approve'
    }
  },
  modelDiscovery: {
    kind: 'session',
    listingNamesConfiguredModel: false,
    inPrivateFolder: true,
    listsOnDemand: true,
    listsEffortPerModel: true,
    deleteSessionExtension: '_session/delete',
    listsCommandsInChatFolder: true
  },
  instructions: deliverMistralVibeInstructions,
  compaction: true,
  compactionInstructions: true,
  transcriptImport: null,
  sessionHistory: {
    rowAgents: [],
    rowSessionId: (link) => link.handle.nativeId,
    parseResumeArgs: () => null
  }
}
