import { describe, expect, it, vi } from 'vitest'
import type { PromptResponse } from '../generated/acp-protocol.generated'
import { AcpAgentError } from '../transport/acp-errors'
import { AcpPromptRequest } from './acp-prompt-request'

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a PromptResponse's only field this fake needs is stopReason.
const END_TURN = { stopReason: 'end_turn' } as PromptResponse

describe('AcpPromptRequest transient retry', () => {
  it('retries a provider 5xx and then succeeds', async () => {
    vi.useFakeTimers()
    try {
      const request = new AcpPromptRequest(false)
      let attempts = 0
      const run = request.run(async () => {
        attempts += 1
        if (attempts < 3) {
          throw new AcpAgentError(-32603, 'API error occurred: Status 520 Content-Type "text/html"')
        }
        return END_TURN
      })
      await vi.runAllTimersAsync()
      await expect(run).resolves.toBe(END_TURN)
      expect(attempts).toBe(3)
    } finally {
      vi.useRealTimers()
    }
  })

  it('gives up after three transient retries', async () => {
    vi.useFakeTimers()
    try {
      const request = new AcpPromptRequest(false)
      let attempts = 0
      const run = request.run(async () => {
        attempts += 1
        throw new AcpAgentError(-32603, 'raw_status_code: 502')
      })
      const rejection = expect(run).rejects.toThrow('raw_status_code: 502')
      await vi.runAllTimersAsync()
      await rejection
      expect(attempts).toBe(4)
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not retry a permanent provider answer', async () => {
    const request = new AcpPromptRequest(false)
    let attempts = 0
    await expect(
      request.run(async () => {
        attempts += 1
        throw new AcpAgentError(-32603, 'bad request')
      })
    ).rejects.toThrow('bad request')
    expect(attempts).toBe(1)
  })
})
