// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Bot } from '../../../../../shared/bot-types'
import type { ClaudeRateLimitAccountsState } from '../../../../../shared/agent-accounts/managed-account-types'
import { BotClaudeAccountPicker } from './BotAccountSettings'

const account = (id: string, email: string) => ({
  id,
  email,
  authMethod: 'subscription-oauth' as const,
  createdAt: 1,
  updatedAt: 1,
  lastAuthenticatedAt: 1
})

const CLAUDE: ClaudeRateLimitAccountsState = {
  accounts: [account('work-id', 'me@work.example'), account('personal-id', 'me@personal.example')],
  activeAccountId: 'work-id',
  systemDefaultEmail: 'me@system.example'
}

const ON_SYSTEM: ClaudeRateLimitAccountsState = { ...CLAUDE, activeAccountId: null }

type PickerBot = Pick<Bot, 'name' | 'agentAccounts'>

function botWith(claude?: string): PickerBot {
  return { name: 'Claude Personal', agentAccounts: claude ? { claude } : undefined }
}

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

function render(bot: PickerBot, choose = vi.fn(), claude = CLAUDE) {
  act(() => root.render(<BotClaudeAccountPicker bot={bot} claude={claude} choose={choose} />))
  const radios = [...host.querySelectorAll<HTMLButtonElement>('[role="radio"]')]
  const checked = radios.filter((radio) => radio.getAttribute('aria-checked') === 'true')
  return { radios, checked: checked.map((radio) => radio.textContent), choose }
}

it('marks the host selection when the bot has no pin, and names the account it follows', () => {
  const { radios, checked } = render(botWith())
  expect(radios.map((radio) => radio.textContent)).toEqual([
    'Host’s selectionFollows Settings › Accounts, now me@work.example.',
    'System defaultme@system.example',
    'me@work.example',
    'me@personal.example'
  ])
  expect(checked).toEqual(['Host’s selectionFollows Settings › Accounts, now me@work.example.'])
  expect(host.querySelector('[role="alert"]')).toBeNull()
})

it('marks a pinned account and System default', () => {
  expect(render(botWith('personal-id')).checked).toEqual(['me@personal.example'])
  expect(render(botWith('system')).checked).toEqual(['System defaultme@system.example'])
})

it('sets a pin, System default, and clears back to the host selection', () => {
  const { radios, choose } = render(botWith('system'))
  act(() => radios[3]!.click())
  act(() => radios[1]!.click())
  act(() => radios[0]!.click())
  expect(choose.mock.calls).toEqual([['personal-id'], ['system'], [null]])
})

it('warns when the pinned account was removed and shows it on the host selection', () => {
  const { checked } = render(botWith('gone-id'))
  expect(host.querySelector('[role="alert"]')?.textContent).toContain(
    'The account Claude Personal picked is no longer saved'
  )
  expect(checked).toEqual(['Host’s selectionFollows Settings › Accounts, now me@work.example.'])
})

it("names System default by the login Claude itself holds, never a saved account's", () => {
  const { radios } = render(botWith(), vi.fn(), ON_SYSTEM)
  expect(radios[0]!.textContent).toBe(
    'Host’s selectionFollows Settings › Accounts, now System default (me@system.example).'
  )
  expect(radios[1]!.textContent).toBe('System defaultme@system.example')
})
