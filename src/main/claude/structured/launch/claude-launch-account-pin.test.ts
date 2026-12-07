import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import {
  pinnedClaudeAccountHome,
  preparePinnedClaudeAccount,
  type PinnedClaudeAccountRouter
} from './claude-launch-account'
import {
  claudeProfileMarkerPath,
  describeClaudeProfile
} from '../../../claude-accounts/profiles/claude-profile-paths'

let dataRoot = ''
beforeEach(() => {
  dataRoot = mkdtempSync(join(tmpdir(), 'orca-pin-'))
})
afterEach(() => rmSync(dataRoot, { recursive: true, force: true }))

function router(): PinnedClaudeAccountRouter & Parameters<typeof pinnedClaudeAccountHome>[0] {
  return {
    envReady: Promise.resolve(),
    pointerPath: join(dataRoot, 'claude-profiles', 'selected-host'),
    coveredBySystemDefault: () => false,
    describe: (accountId) =>
      describeClaudeProfile(dataRoot, accountId, { executionHostId: 'local', runtime: 'host' }),
    setUp: async (profile) => {
      mkdirSync(profile.home, { recursive: true })
      writeFileSync(claudeProfileMarkerPath(profile), '{}')
      return { outcome: 'prepared', surfaces: {}, warnings: [] }
    },
    accountHome: (accountId) =>
      describeClaudeProfile(dataRoot, accountId, { executionHostId: 'local', runtime: 'host' })
        .home,
    userConfigDir: () => undefined,
    systemDefaultHome: () => '/home/me/.claude'
  }
}

it("routes a pinned account's launch to its own home, whatever the host selected", async () => {
  const env: Record<string, string> = {
    CLAUDE_CONFIG_DIR: '/data/claude-profiles/work-id/home',
    ORCA_CLAUDE_INJECTED_CONFIG_DIR: '/data/claude-profiles/work-id/home'
  }
  const recipe = await preparePinnedClaudeAccount(router(), env, { accountId: 'personal-id' })
  const home = router().describe('personal-id').home
  expect(recipe).toEqual({ route: 'managed', accountId: 'personal-id', home })
  expect(env.CLAUDE_CONFIG_DIR).toBe(home)
  expect(env.ORCA_CLAUDE_PROFILE_POINTER).toBe(
    join(dataRoot, 'claude-profiles', 'pinned', 'personal-id')
  )
  expect(readFileSync(env.ORCA_CLAUDE_PROFILE_POINTER, 'utf8')).toBe(home)
})

it("drops the host selection's injected home when a bot pins System default", async () => {
  const env: Record<string, string> = {
    CLAUDE_CONFIG_DIR: '/data/claude-profiles/work-id/home',
    ORCA_CLAUDE_INJECTED_CONFIG_DIR: '/data/claude-profiles/work-id/home'
  }
  const recipe = await preparePinnedClaudeAccount(router(), env, { accountId: null })
  expect(recipe).toEqual({ route: 'system', home: '/home/me/.claude', configDir: null })
  expect(env.CLAUDE_CONFIG_DIR).toBeUndefined()
  expect(env.ORCA_CLAUDE_PROFILE_POINTER).toBe(
    join(dataRoot, 'claude-profiles', 'pinned', 'system')
  )
})

// The outgrown-child check compares the home a start would use now with the home the child ran
// under; if they differ for a pinned bot, every send retires the agent before it can answer.
it('names the same home the pinned launch runs under', async () => {
  for (const pin of [{ accountId: 'personal-id' }, { accountId: null }]) {
    const recipe = await preparePinnedClaudeAccount(router(), {}, pin)
    expect(pinnedClaudeAccountHome(router(), pin)).toBe(recipe.home)
  }
})
