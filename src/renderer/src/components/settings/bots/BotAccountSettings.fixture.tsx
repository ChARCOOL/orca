import { defineFixture } from '../../../component-fixtures/component-fixture'
import type { ClaudeRateLimitAccountsState } from '../../../../../shared/agent-accounts/managed-account-types'
import { BotClaudeAccountPicker } from './BotAccountSettings'

const ignore = (): void => {}

const account = (id: string, email: string, displayName?: string) => ({
  id,
  email,
  displayName,
  authMethod: 'subscription-oauth' as const,
  createdAt: 1,
  updatedAt: 1,
  lastAuthenticatedAt: 1
})

const claude: ClaudeRateLimitAccountsState = {
  accounts: [
    account('work-id', 'alex@work.example', 'Work'),
    account('personal-id', 'alex@personal.example')
  ],
  activeAccountId: 'work-id',
  systemDefaultEmail: 'alex@personal.example'
}

export const pinned = defineFixture({
  width: 420,
  render: () => (
    <BotClaudeAccountPicker
      bot={{ name: 'Claude Personal', agentAccounts: { claude: 'personal-id' } }}
      claude={claude}
      choose={ignore}
    />
  )
})

export const removedAccount = defineFixture({
  width: 420,
  render: () => (
    <BotClaudeAccountPicker
      bot={{ name: 'Claude Personal', agentAccounts: { claude: 'gone-id' } }}
      claude={claude}
      choose={ignore}
    />
  )
})
