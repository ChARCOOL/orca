import type { CommandHandler } from '../dispatch/dispatch'
import { getOptionalStringFlag, getRequiredStringFlag } from '../arguments/flags'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import { resolveSavedAccountId } from '../accounts/account-selection'
import { callBots, findBot, type BotsListResult } from './bot'
import type { Bot } from '../../shared/bot-types'
import type { ClaudeRateLimitAccountsState } from '../../shared/agent-accounts/managed-account-types'
import { getManagedAccountLookupNames } from '../../shared/agent-accounts/managed-account-display-names'
import { BOT_ACCOUNT_SYSTEM, resolveBotClaudeAccount } from '../../shared/bots/bot-agent-accounts'

/** Words `--account` takes to put a bot back on the host's selection. */
const INHERIT_WORDS = new Set(['inherit', 'clear'])

type BotAccountRow = {
  botId: string
  bot: string
  agent: string
  /** What the bot is set to: `inherit`, `system`, or a saved account id. */
  claude: string
  /** What its launches run on now. */
  effective: 'host-selection' | 'system' | 'account'
  accountId: string | null
  email: string | null
  /** The pinned account is no longer saved; launches fall back to the host's selection. */
  missing: boolean
}

function readAgentFlag(flags: Map<string, string | boolean>): 'claude' {
  const agent = getOptionalStringFlag(flags, 'agent') ?? 'claude'
  if (agent !== 'claude') {
    throw new RuntimeClientError(
      'invalid_argument',
      `Per-bot accounts support --agent claude only for now, not "${agent}".`
    )
  }
  return agent
}

function rowOf(bot: Bot, claude: ClaudeRateLimitAccountsState): BotAccountRow {
  const resolution = resolveBotClaudeAccount(
    bot.agentAccounts,
    claude.accounts.map((account) => account.id)
  )
  const emailOf = (id: string): string | null =>
    claude.accounts.find((account) => account.id === id)?.email ?? null
  const base = { botId: bot.id, bot: bot.name, agent: bot.agent }
  switch (resolution.kind) {
    case 'inherit':
      return {
        ...base,
        claude: 'inherit',
        effective: 'host-selection',
        accountId: claude.activeAccountId,
        email: claude.activeAccountId ? emailOf(claude.activeAccountId) : null,
        missing: false
      }
    case 'system':
      return {
        ...base,
        claude: BOT_ACCOUNT_SYSTEM,
        effective: 'system',
        accountId: null,
        email: claude.systemDefaultEmail ?? null,
        missing: false
      }
    case 'account':
      return {
        ...base,
        claude: resolution.accountId,
        effective: 'account',
        accountId: resolution.accountId,
        email: emailOf(resolution.accountId),
        missing: false
      }
    case 'missing':
      return {
        ...base,
        claude: resolution.accountId,
        effective: 'host-selection',
        accountId: claude.activeAccountId,
        email: claude.activeAccountId ? emailOf(claude.activeAccountId) : null,
        missing: true
      }
  }
}

function formatRow(row: BotAccountRow): string {
  const runsOn = row.email ?? (row.accountId ? row.accountId : 'system')
  if (row.missing) {
    return `${row.bot}: Claude account ${row.claude} is no longer saved. Warning: its launches use the host's selection (${runsOn}) until you set another account or inherit.`
  }
  switch (row.effective) {
    case 'host-selection':
      return `${row.bot}: Claude follows the host's selection (now ${runsOn})`
    case 'system':
      return `${row.bot}: Claude runs on System default${row.email ? ` (${row.email})` : ''}`
    case 'account':
      return `${row.bot}: Claude runs on ${runsOn} (${row.accountId})`
  }
}

function readClaudeAccounts(client: Parameters<CommandHandler>[0]['client']) {
  return client.call<{ claude: ClaudeRateLimitAccountsState }>('accounts.list', {
    refreshUsage: false
  })
}

export const BOT_ACCOUNT_HANDLERS: Record<string, CommandHandler> = {
  'bot account': async ({ flags, client, json }) => {
    readAgentFlag(flags)
    const selector = getOptionalStringFlag(flags, 'bot')
    const bots = selector
      ? [await findBot(client, selector)]
      : (await callBots<BotsListResult>(client, 'bots.list')).result.bots
    const accounts = await readClaudeAccounts(client)
    const rows = bots.map((bot) => rowOf(bot, accounts.result.claude))
    printResult({ ...accounts, result: { bots: rows } }, json, (value) =>
      value.bots.length > 0 ? value.bots.map(formatRow).join('\n') : 'No bots on this host.'
    )
  },
  'bot account set': async ({ flags, client, json }) => {
    readAgentFlag(flags)
    const bot = await findBot(client, getRequiredStringFlag(flags, 'bot'))
    const query = getRequiredStringFlag(flags, 'account').trim()
    const claude = (await readClaudeAccounts(client)).result.claude
    const choice = INHERIT_WORDS.has(query.toLowerCase())
      ? null
      : query.toLowerCase() === BOT_ACCOUNT_SYSTEM
        ? BOT_ACCOUNT_SYSTEM
        : resolveSavedAccountId('Claude', getManagedAccountLookupNames(claude.accounts), query)
    const updated = await callBots<{ bot: Bot }>(client, 'bots.update', {
      botId: bot.id,
      updates: { agentAccounts: { claude: choice } }
    })
    printResult({ ...updated, result: rowOf(updated.result.bot, claude) }, json, formatRow)
  }
}
