import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

/** The value that pins a provider's own sign-in outside Orca's saved accounts. */
export const BOT_ACCOUNT_SYSTEM = 'system'

const AccountChoice = lazyZodSchema(() => z.string().trim().min(1).max(256))

/** The provider account each of a bot's launches runs on, by provider; an absent provider follows
 *  the host's selection. Keyed by provider so a bot keeps its choice for an agent it switches back to.
 *  Only Claude reads it today. */
export const BotAgentAccountsSchema = lazyZodSchema(() =>
  z.object({ claude: AccountChoice.optional() }).strict()
)

export type BotAgentAccounts = z.infer<typeof BotAgentAccountsSchema>

/** One provider's change: an account id or `system` sets it, null clears it (follow the host). */
export const BotAgentAccountsUpdateSchema = lazyZodSchema(() =>
  z.object({ claude: AccountChoice.nullable().optional() }).strict()
)

export type BotAgentAccountsUpdate = z.infer<typeof BotAgentAccountsUpdateSchema>

export function mergeBotAgentAccounts(
  current: BotAgentAccounts | undefined,
  update: BotAgentAccountsUpdate
): BotAgentAccounts | undefined {
  const next: BotAgentAccounts = { ...current }
  if (update.claude === null) {
    delete next.claude
  } else if (update.claude !== undefined) {
    next.claude = update.claude
  }
  return Object.keys(next).length > 0 ? next : undefined
}

/** How a bot's launch picks its Claude account. `inherit`: the host's selection decides.
 *  `missing`: the pinned account is gone, so the launch falls back to the host's selection. */
export type BotClaudeAccountResolution =
  | { kind: 'inherit' }
  | { kind: 'system' }
  | { kind: 'account'; accountId: string }
  | { kind: 'missing'; accountId: string }

export function resolveBotClaudeAccount(
  accounts: BotAgentAccounts | undefined,
  savedAccountIds: readonly string[]
): BotClaudeAccountResolution {
  const choice = accounts?.claude
  if (!choice) {
    return { kind: 'inherit' }
  }
  if (choice === BOT_ACCOUNT_SYSTEM) {
    return { kind: 'system' }
  }
  return savedAccountIds.includes(choice)
    ? { kind: 'account', accountId: choice }
    : { kind: 'missing', accountId: choice }
}

/** The account a launch pins, or null to follow the host's selection (inherit, or a removed account). */
export function botClaudeLaunchAccount(
  resolution: BotClaudeAccountResolution
): { accountId: string | null } | null {
  switch (resolution.kind) {
    case 'system':
      return { accountId: null }
    case 'account':
      return { accountId: resolution.accountId }
    case 'inherit':
    case 'missing':
      return null
  }
}
