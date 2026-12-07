import type { Bot } from '../../shared/bot-types'
import type { AgentSessionRecord } from '../../shared/agent-session/lifecycle/agent-session-record'
import type { BotLookAroundStore } from './bot-look-around-store'
import type { LaunchAccountPin } from '../../shared/agent-accounts/launch-account-pin'
import {
  botClaudeLaunchAccount,
  resolveBotClaudeAccount
} from '../../shared/bots/bot-agent-accounts'

/** Each bot warns once per missing account, not on every launch of every chat. */
const warnedMissing = new Set<string>()

/** The account a bot session's launch is pinned to, by the bot's own choice for this provider;
 *  null follows the host's selection. A pinned account that was removed falls back to the host's
 *  selection with a warning, never failing the launch. */
export function botSessionLaunchAccount(
  bot: Pick<Bot, 'id' | 'name' | 'agentAccounts'> | null,
  provider: string,
  savedClaudeAccountIds: () => readonly string[],
  warn: (message: string) => void = (message) => console.warn(message)
): LaunchAccountPin | null {
  if (!bot || provider !== 'claude') {
    return null
  }
  const resolution = resolveBotClaudeAccount(bot.agentAccounts, savedClaudeAccountIds())
  if (resolution.kind === 'missing') {
    const key = `${bot.id}:${resolution.accountId}`
    if (!warnedMissing.has(key)) {
      warnedMissing.add(key)
      warn(
        `[bots] ${bot.name}'s Claude account ${resolution.accountId} is no longer saved; its launches use the host's selected account. Run \`orca bot account set --bot "${bot.name}" --account <id|email|system|inherit>\`.`
      )
    }
  }
  return botClaudeLaunchAccount(resolution)
}

/** The bot a session belongs to: its chats and automations by home, Look around and memory upkeep by run. */
export function botOfLaunchRecord(
  bots: { byHome: (workspaceId: string) => Bot | null; byId: (botId: string) => Bot | undefined },
  runs: Pick<BotLookAroundStore, 'botOfLook' | 'botOfTidyUp'>,
  record: Pick<AgentSessionRecord, 'sessionId' | 'location'>
): Bot | null {
  const runBotId = runs.botOfLook(record.sessionId) ?? runs.botOfTidyUp(record.sessionId)
  return (
    bots.byHome(record.location.workspaceId) ?? (runBotId ? (bots.byId(runBotId) ?? null) : null)
  )
}
