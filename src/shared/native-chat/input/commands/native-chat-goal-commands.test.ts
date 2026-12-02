import { describe, expect, it } from 'vitest'
import { getAgentSlashCommands } from './native-chat-slash-commands'
import { getTextDrivenNativeChatCommands } from './native-chat-agent-profiles'
import { structuredAgentSessionPickEntersGoalMode } from '../../../agent-session/view/structured-agent-session-goal-mode'
import type { NativeChatPickerItem } from '../composer/native-chat-picker-items'

const goalCommand = (agent: 'omp' | 'mistral-vibe') =>
  getAgentSlashCommands(agent).find((command) => command.name === 'goal')

describe('goal command availability', () => {
  it('offers goal as a builtin for OMP and Mistral Vibe', () => {
    expect(goalCommand('omp')?.builtin).toBe(true)
    expect(goalCommand('mistral-vibe')?.builtin).toBe(true)
  })

  it('passes goal through as text for both agents', () => {
    expect(getTextDrivenNativeChatCommands('omp').map((command) => command.name)).toContain('goal')
    expect(
      getTextDrivenNativeChatCommands('mistral-vibe').map((command) => command.name)
    ).toContain('goal')
  })

  it('enters goal mode for a builtin goal without host goals', () => {
    const item: NativeChatPickerItem = {
      kind: 'command',
      id: 'command:goal',
      name: 'goal',
      token: '/goal',
      description: 'Set or view the goal',
      skillCollision: false,
      builtin: true
    }
    expect(structuredAgentSessionPickEntersGoalMode(item, false)).toBe(true)
  })
})
