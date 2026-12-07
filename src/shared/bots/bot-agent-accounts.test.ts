import { describe, expect, it } from 'vitest'
import {
  botClaudeLaunchAccount,
  mergeBotAgentAccounts,
  resolveBotClaudeAccount
} from './bot-agent-accounts'

const SAVED = ['work-id', 'personal-id']

describe('per-bot Claude account', () => {
  it('pins a saved account over the host selection, and System default when asked', () => {
    expect(
      botClaudeLaunchAccount(resolveBotClaudeAccount({ claude: 'personal-id' }, SAVED))
    ).toEqual({ accountId: 'personal-id' })
    expect(botClaudeLaunchAccount(resolveBotClaudeAccount({ claude: 'system' }, SAVED))).toEqual({
      accountId: null
    })
  })

  it('follows the host selection when the bot has no choice or inherits again', () => {
    expect(resolveBotClaudeAccount(undefined, SAVED)).toEqual({ kind: 'inherit' })
    const cleared = mergeBotAgentAccounts({ claude: 'personal-id' }, { claude: null })
    expect(cleared).toBeUndefined()
    expect(botClaudeLaunchAccount(resolveBotClaudeAccount(cleared, SAVED))).toBeNull()
  })

  it('falls back to the host selection when the pinned account was removed', () => {
    const resolution = resolveBotClaudeAccount({ claude: 'removed-id' }, SAVED)
    expect(resolution).toEqual({ kind: 'missing', accountId: 'removed-id' })
    expect(botClaudeLaunchAccount(resolution)).toBeNull()
  })
})
