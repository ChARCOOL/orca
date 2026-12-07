import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { renameWithWindowsRetry } from '../../../filesystem/windows-rename-retry'
import { prepareClaudeProfileForLaunch } from '../../../claude-accounts/profiles/routing/claude-profile-launch-preparation'
import type { LaunchAccountPin } from '../../../../shared/agent-accounts/launch-account-pin'
import type { ClaudeAccountRecipe } from '../../../../shared/agent-session/lifecycle/accounts/agent-session-acquired-account'
import type { ClaudeProfileRouter } from '../../../claude-accounts/profiles/routing/claude-profile-router'
import { applyClaudeEnvPatch } from '../../../claude-accounts/runtime-auth/environment'
import {
  CLAUDE_INJECTED_CONFIG_DIR_ENV,
  CLAUDE_PROFILE_POINTER_ENV
} from '../../../../shared/agent-accounts/claude/claude-profile-routing'
import { claudeConfigDirEnvPatch } from './claude-config-dir-pin'
import { resolveStructuredClaudeAccountHomePath } from '../../../runtime/agent-session/environment/structured-agent-account-home'

/** The account a launch runs under is the current selection, or the account it is pinned to; the
 *  receipt records what it used. */
export async function prepareClaudeLaunchAccount(
  router: ClaudeProfileRouter | undefined,
  env: Record<string, string>,
  recordHome: string,
  pin?: LaunchAccountPin | null
): Promise<ClaudeAccountRecipe> {
  if (!router) {
    return { route: 'system', home: recordHome, configDir: env.CLAUDE_CONFIG_DIR ?? null }
  }
  if (pin) {
    return preparePinnedClaudeAccount(router, env, pin)
  }
  const preparation = await router.prepareLaunch()
  const home =
    preparation.provenance === 'system'
      ? await resolveStructuredClaudeAccountHomePath({
          launchEnv: env,
          wslDistro: null,
          getClaudeConfigDirectory: () => router.systemDefaultHome()
        })
      : preparation.configDir
  applyClaudeEnvPatch(env, preparation.envPatch)
  return preparation.provenance.startsWith('profile:')
    ? { route: 'managed', accountId: preparation.provenance.slice('profile:'.length), home }
    : { route: 'system', home, configDir: env.CLAUDE_CONFIG_DIR ?? null }
}

/** The router surface a pinned launch reads; a pin never touches the host's selection. */
export type PinnedClaudeAccountRouter = Pick<
  ClaudeProfileRouter,
  | 'envReady'
  | 'coveredBySystemDefault'
  | 'describe'
  | 'setUp'
  | 'pointerPath'
  | 'userConfigDir'
  | 'systemDefaultHome'
>

export async function preparePinnedClaudeAccount(
  router: PinnedClaudeAccountRouter,
  env: Record<string, string>,
  pin: LaunchAccountPin
): Promise<ClaudeAccountRecipe> {
  // Dock launches read the user's CLAUDE_CONFIG_DIR from the login shell.
  await router.envReady
  // An account still on the System default login runs there, as the host's selection would.
  const accountId =
    pin.accountId && !router.coveredBySystemDefault(pin.accountId) ? pin.accountId : null
  if (accountId) {
    // The selection's own rules: first setup must succeed, later refreshes wait a bounded time.
    const profile = router.describe(accountId)
    await prepareClaudeProfileForLaunch(profile, (value) => router.setUp(value))
    const home = profile.home
    applyClaudeEnvPatch(env, {
      [CLAUDE_PROFILE_POINTER_ENV]: await pinnedClaudePointer(router.pointerPath, accountId, home),
      CLAUDE_CONFIG_DIR: home,
      [CLAUDE_INJECTED_CONFIG_DIR_ENV]: home
    })
    return { route: 'managed', accountId, home }
  }
  // A home Orca injected for the host's selection is not the user's own System default.
  if (env.CLAUDE_CONFIG_DIR && env.CLAUDE_CONFIG_DIR === env[CLAUDE_INJECTED_CONFIG_DIR_ENV]) {
    delete env.CLAUDE_CONFIG_DIR
  }
  delete env[CLAUDE_INJECTED_CONFIG_DIR_ENV]
  const userConfigDir = router.userConfigDir()
  if (userConfigDir && !env.CLAUDE_CONFIG_DIR) {
    env.CLAUDE_CONFIG_DIR = userConfigDir
  }
  applyClaudeEnvPatch(env, {
    [CLAUDE_PROFILE_POINTER_ENV]: await pinnedClaudePointer(router.pointerPath, null, '')
  })
  const home = router.systemDefaultHome()
  return { route: 'system', home, configDir: env.CLAUDE_CONFIG_DIR ?? null }
}

/** Pins the account a launch would run under now, without preparing its folder: managed settings
 *  can refuse flags per account, so flag checks must ask as that account. */
export async function withClaudeLaunchAccountPin(
  router: ClaudeProfileRouter | undefined,
  env: Record<string, string>,
  recordHome: string,
  pin?: LaunchAccountPin | null
): Promise<Record<string, string>> {
  const pinnedHome = router && pin ? pinnedClaudeAccountHome(router, pin) : null
  const home =
    pinnedHome ??
    (router
      ? await resolveStructuredClaudeAccountHomePath({
          launchEnv: env,
          wslDistro: null,
          purpose: 'identity',
          getClaudeConfigDirectory: () => router.systemDefaultHome()
        })
      : recordHome)
  return { ...env, ...claudeConfigDirEnvPatch(home, { env }) }
}

/** The home a pinned launch runs under, named without preparing it: the home it records. An account
 *  still on the System default login runs there, as the host's selection would. */
export function pinnedClaudeAccountHome(
  router: Pick<ClaudeProfileRouter, 'coveredBySystemDefault' | 'accountHome' | 'systemDefaultHome'>,
  pin: LaunchAccountPin
): string {
  return pin.accountId && !router.coveredBySystemDefault(pin.accountId)
    ? router.accountHome(pin.accountId)
    : router.systemDefaultHome()
}

/** A pointer like the host's, for launches pinned to one account (null: System default), so a
 *  `claude` the pinned agent runs reads the same account rather than the host's selection. */
export async function pinnedClaudePointer(
  hostPointerPath: string,
  accountId: string | null,
  home: string
): Promise<string> {
  const path = join(dirname(hostPointerPath), 'pinned', accountId ?? 'system')
  if ((await readFile(path, 'utf8').catch(() => null)) === home) {
    return path
  }
  await mkdir(dirname(path), { recursive: true, mode: 0o700 })
  const temporary = `${path}.${process.pid}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, home, { mode: 0o600 })
    await renameWithWindowsRetry(temporary, path)
  } finally {
    await rm(temporary, { force: true })
  }
  return path
}
