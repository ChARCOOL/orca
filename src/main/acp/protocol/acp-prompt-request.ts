import { delayUnlessAborted } from '../../../shared/concurrency/abort-aware-delay'
import { AcpAgentError, transientProviderFailure } from '../transport/acp-errors'
import type { PromptResponse } from '../generated/acp-protocol.generated'

const TRANSIENT_ATTEMPTS = 3
const TRANSIENT_BASE_MS = 500
const TRANSIENT_CAP_MS = 8_000
const BUSY_BASE_MS = 1_000
const BUSY_CAP_MS = 5_000

/** Full jitter: a retry storm spreads instead of landing together. */
function jitteredDelay(baseMs: number, capMs: number, attempt: number): number {
  return Math.random() * Math.min(capMs, baseMs * 2 ** attempt)
}

function sessionBusy(error: unknown): boolean {
  return (
    error instanceof AcpAgentError &&
    error.code === -32003 &&
    typeof error.data === 'object' &&
    error.data !== null &&
    'reason' in error.data &&
    error.data.reason === 'session_busy'
  )
}

/** Retain one logical prompt; only an explicit busy refusal permits another wire attempt. */
export class AcpPromptRequest {
  private active?: AbortController
  private closedWith?: Error
  private waiting = false

  constructor(private readonly retryBusy: boolean) {}

  get waitingToRetry(): boolean {
    return this.waiting
  }

  async run(request: () => Promise<PromptResponse>): Promise<PromptResponse> {
    if (this.active) {
      throw new Error('ACP prompt already in progress')
    }
    const active = new AbortController()
    this.active = active
    try {
      let busyAttempt = 0
      let transientAttempt = 0
      for (;;) {
        if (this.closedWith) {
          throw this.closedWith
        }
        if (active.signal.aborted) {
          return { stopReason: 'cancelled' }
        }
        try {
          this.waiting = false
          return await request()
        } catch (error) {
          if (transientProviderFailure(error) && transientAttempt < TRANSIENT_ATTEMPTS) {
            transientAttempt += 1
            this.waiting = true
            await delayUnlessAborted(
              jitteredDelay(TRANSIENT_BASE_MS, TRANSIENT_CAP_MS, transientAttempt),
              active.signal
            )
            continue
          }
          if (!this.retryBusy || !sessionBusy(error)) {
            throw error
          }
        }
        busyAttempt += 1
        this.waiting = true
        await delayUnlessAborted(
          jitteredDelay(BUSY_BASE_MS, BUSY_CAP_MS, busyAttempt),
          active.signal
        )
      }
    } finally {
      this.waiting = false
      this.active = undefined
    }
  }

  cancel(): void {
    this.active?.abort()
  }

  close(error: Error): void {
    this.closedWith = error
    this.cancel()
  }
}
