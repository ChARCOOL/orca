import { describe, expect, it } from 'vitest'
import { structuredAgentSessionTypedGoalObjective } from './structured-agent-session-composer'

describe('structuredAgentSessionTypedGoalObjective', () => {
  it('takes the objective from a typed /goal', () => {
    expect(structuredAgentSessionTypedGoalObjective('/goal ship the fix', false)).toBe(
      'ship the fix'
    )
  })

  it('leaves bare /goal to goal mode', () => {
    expect(structuredAgentSessionTypedGoalObjective('/goal', false)).toBeNull()
  })

  it('keeps host goal controls out of objectives', () => {
    expect(structuredAgentSessionTypedGoalObjective('/goal pause', true)).toBeNull()
    expect(structuredAgentSessionTypedGoalObjective('/goal pause', false)).toBe('pause')
  })

  it('ignores ordinary messages', () => {
    expect(structuredAgentSessionTypedGoalObjective('ship the fix', false)).toBeNull()
  })
})
