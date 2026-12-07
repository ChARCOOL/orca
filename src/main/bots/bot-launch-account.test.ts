import { expect, it, vi } from 'vitest'
import { botSessionLaunchAccount } from './bot-launch-account'

const bot = { id: 'bot-1', name: 'Claude Personal', agentAccounts: { claude: 'gone-id' } }

it('warns once and falls back to the host selection when a bot pins a removed account', () => {
  const warn = vi.fn()
  expect(botSessionLaunchAccount(bot, 'claude', () => ['work-id'], warn)).toBeNull()
  expect(botSessionLaunchAccount(bot, 'claude', () => ['work-id'], warn)).toBeNull()
  expect(warn).toHaveBeenCalledTimes(1)
  expect(warn.mock.calls[0]?.[0]).toContain("host's selected account")
})

it('pins only Claude launches of a bot, never other providers or non-bot sessions', () => {
  const pinned = { ...bot, agentAccounts: { claude: 'personal-id' } }
  expect(botSessionLaunchAccount(pinned, 'claude', () => ['personal-id'])).toEqual({
    accountId: 'personal-id'
  })
  expect(botSessionLaunchAccount(pinned, 'codex', () => ['personal-id'])).toBeNull()
  expect(botSessionLaunchAccount(null, 'claude', () => ['personal-id'])).toBeNull()
})
