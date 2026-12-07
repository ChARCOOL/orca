// Bot settings › Claude account: which saved Claude account the bot's sessions run on, or the host's
// selection. Only Claude reads the choice today, so other agents show no row.
import { AlertTriangle, Check, UserRound } from 'lucide-react'
import {
  SettingsInsetGroup,
  SettingsInsetRow
} from '@/components/bots/settings-view/BotSettingsRows'
import { useTranslate } from '@/i18n/use-translate'
import { botTarget } from '@/lib/bot-hosts'
import type { Bot } from '../../../../../shared/bot-types'
import type { ClaudeRateLimitAccountsState } from '../../../../../shared/agent-accounts/managed-account-types'
import {
  getManagedAccountInlineLabel,
  getManagedAccountPrimaryLabel
} from '../../../../../shared/agent-accounts/managed-account-display-names'
import {
  BOT_ACCOUNT_SYSTEM,
  resolveBotClaudeAccount,
  type BotClaudeAccountResolution
} from '../../../../../shared/bots/bot-agent-accounts'
import type { BotUpdateParams } from '../../../../../shared/rpc-contract/bots-params'
import type { BotSettingsPage } from '@/components/bots/settings-view/bot-settings-place'
import { useAccountsPaneRoster } from '../accounts/use-accounts-pane-roster'

type Update = (updates: BotUpdateParams['updates']) => Promise<Bot | null>
type Translate = ReturnType<typeof useTranslate>

/** The Claude accounts saved on the bot's own host, where its sessions run. */
function useBotHostClaudeAccounts(bot: Bot): ClaudeRateLimitAccountsState {
  const target = botTarget(bot)
  return useAccountsPaneRoster(target.kind === 'environment' ? target.environmentId : null)
    .ownerClaudeAccounts
}

function resolutionOf(
  bot: Pick<Bot, 'agentAccounts'>,
  claude: ClaudeRateLimitAccountsState
): BotClaudeAccountResolution {
  return resolveBotClaudeAccount(
    bot.agentAccounts,
    claude.accounts.map((account) => account.id)
  )
}

/** System default is whatever Claude itself is signed in as, so name that login, not a saved one. */
function systemDefaultLabel(claude: ClaudeRateLimitAccountsState, t: Translate): string {
  const name = t('settings.bots.account.systemDefault', 'System default')
  return claude.systemDefaultEmail ? `${name} (${claude.systemDefaultEmail})` : name
}

function hostSelectionLabel(claude: ClaudeRateLimitAccountsState, t: Translate): string {
  const active = claude.accounts.find((account) => account.id === claude.activeAccountId)
  return active ? getManagedAccountInlineLabel(active) : systemDefaultLabel(claude, t)
}

/** The root row's value: what the bot is set to, in a few words. */
export function botAccountChoiceLabel(
  resolution: BotClaudeAccountResolution,
  claude: ClaudeRateLimitAccountsState,
  t: Translate
): string {
  switch (resolution.kind) {
    case 'inherit':
      return t('settings.bots.account.hostSelection', 'Host’s selection')
    case 'system':
      return t('settings.bots.account.systemDefault', 'System default')
    case 'account': {
      const account = claude.accounts.find((entry) => entry.id === resolution.accountId)
      return account ? getManagedAccountPrimaryLabel(account) : resolution.accountId
    }
    case 'missing':
      return t('settings.bots.account.removed', 'Removed account')
  }
}

/** The Agent group's row into the picker; Claude bots only. */
export function BotAccountRow({
  bot,
  open
}: {
  bot: Bot
  open: (page: BotSettingsPage) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const claude = useBotHostClaudeAccounts(bot)
  if (bot.agent !== 'claude') {
    return null
  }
  return (
    <SettingsInsetRow
      icon={<UserRound />}
      title={t('settings.bots.account.title', 'Claude account')}
      value={botAccountChoiceLabel(resolutionOf(bot, claude), claude, t)}
      page="account"
      onOpen={() => open('account')}
    />
  )
}

/** The choices, from the host's accounts as given; picking one saves it through bots.update. */
export function BotClaudeAccountPicker({
  bot,
  claude,
  choose
}: {
  bot: Pick<Bot, 'name' | 'agentAccounts'>
  claude: ClaudeRateLimitAccountsState
  /** null follows the host's selection; `system` or an account id pins the bot. */
  choose: (choice: string | null) => void
}): React.JSX.Element {
  const t = useTranslate()
  const resolution = resolutionOf(bot, claude)
  const choice = (
    key: string,
    on: boolean,
    row: { title: string; detail?: string },
    select: () => void
  ): React.JSX.Element => (
    <button
      key={key}
      type="button"
      role="radio"
      aria-checked={on}
      data-inset-row=""
      onClick={select}
      className="block w-full text-left outline-none transition-colors hover:bg-accent/60 focus-visible:bg-accent/60"
    >
      <SettingsInsetRow
        {...row}
        wrapDetail
        end={on ? <Check aria-hidden className="size-4 text-foreground" /> : null}
      />
    </button>
  )
  return (
    <div className="flex flex-col gap-3">
      {resolution.kind === 'missing' ? (
        <p
          role="alert"
          className="flex items-start gap-2 px-1 text-xs leading-4 text-status-warning"
        >
          <AlertTriangle aria-hidden className="mt-px size-3.5 shrink-0" />
          {t(
            'settings.bots.account.removedWarning',
            'The account {{name}} picked is no longer saved, so its sessions use the host’s selection. Pick another account or the host’s selection.',
            { name: bot.name }
          )}
        </p>
      ) : null}
      <div role="radiogroup" aria-label={t('settings.bots.account.title', 'Claude account')}>
        <SettingsInsetGroup
          foot={t(
            'settings.bots.account.description',
            'The Claude account {{name}}’s chats, automations, Look around and memory upkeep run on. Workers it starts follow the host’s selection.',
            { name: bot.name }
          )}
        >
          {choice(
            'inherit',
            resolution.kind === 'inherit' || resolution.kind === 'missing',
            {
              title: t('settings.bots.account.hostSelection', 'Host’s selection'),
              detail: t(
                'settings.bots.account.hostSelectionDetail',
                'Follows Settings › Accounts, now {{account}}.',
                { account: hostSelectionLabel(claude, t) }
              )
            },
            () => choose(null)
          )}
          {choice(
            BOT_ACCOUNT_SYSTEM,
            resolution.kind === 'system',
            {
              title: t('settings.bots.account.systemDefault', 'System default'),
              detail:
                claude.systemDefaultEmail ??
                t(
                  'settings.bots.account.systemDefaultDetail',
                  'Claude’s own sign-in on this computer'
                )
            },
            () => choose(BOT_ACCOUNT_SYSTEM)
          )}
          {claude.accounts.map((account) =>
            choice(
              account.id,
              resolution.kind === 'account' && resolution.accountId === account.id,
              {
                title: getManagedAccountPrimaryLabel(account),
                detail: account.displayName?.trim() ? account.email : undefined
              },
              () => choose(account.id)
            )
          )}
        </SettingsInsetGroup>
      </div>
    </div>
  )
}

export function BotAccountSettings({
  bot,
  update
}: {
  bot: Bot
  update: Update
}): React.JSX.Element {
  const claude = useBotHostClaudeAccounts(bot)
  return (
    <BotClaudeAccountPicker
      bot={bot}
      claude={claude}
      choose={(choice) => void update({ agentAccounts: { claude: choice } })}
    />
  )
}
