import { expect, it, vi } from 'vitest'
import { agentSessionRecordFixture } from '../../../../shared/agent-session/lifecycle/records/agent-session-record.test-fixture'
import type { LaunchAccountPin } from '../../../../shared/agent-accounts/launch-account-pin'
import { OrcaRuntimeWithStructuredSessionAccountHome } from './structured-session-account-home'

vi.mock('../../../claude-accounts/profiles/routing/claude-profile-installed-router', () => ({
  getClaudeProfileRouter: () => ({
    coveredBySystemDefault: () => false,
    accountHome: (accountId: string) => `/data/claude-profiles/${accountId}/home`,
    systemDefaultHome: () => '/home/me/.claude'
  })
}))

const record = { ...agentSessionRecordFixture(), provider: 'claude' as const }

type HomeRead = Pick<
  OrcaRuntimeWithStructuredSessionAccountHome,
  'resolveStructuredAgentLaunchAccountHome'
>

// Only the pin is the bot host's part of this read; the rest of the runtime stays out of it.
function runtimeWithPin(pin: LaunchAccountPin | null): HomeRead {
  const runtime: HomeRead = Object.create(OrcaRuntimeWithStructuredSessionAccountHome.prototype)
  return Object.assign(runtime, { botSessionLaunchAccountPin: () => pin })
}

// A pinned bot's child runs under the pinned home; reading the host's selection here instead made
// every send retire the agent as outgrown (reason=account), so the bot never answered.
it("reads a pinned bot session's launch home from its pin, not the host's selection", async () => {
  const read = (pin: LaunchAccountPin) =>
    runtimeWithPin(pin).resolveStructuredAgentLaunchAccountHome(record, 'identity')
  expect(await read({ accountId: 'personal-id' })).toEqual({
    variable: 'CLAUDE_CONFIG_DIR',
    path: '/data/claude-profiles/personal-id/home'
  })
  expect(await read({ accountId: null })).toEqual({
    variable: 'CLAUDE_CONFIG_DIR',
    path: '/home/me/.claude'
  })
})
