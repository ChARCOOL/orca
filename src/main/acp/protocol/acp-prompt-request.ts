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

/** Retain logical prompts; only an explicit busy refusal permits another wire attempt. */
export class AcpPromptRequest {
  private readonly active = new Set<AbortController>()
  private closedWith?: Error
  private waitingCount = 0

  constructor(
    private readonly retryBusy: boolean,
    private readonly concurrent = false
  ) {}

  get waitingToRetry(): boolean {
    return this.waitingCount > 0
  }

  willRetry(error: unknown): boolean {
    return this.retryBusy && sessionBusy(error)
  }

  async run(request: (release: () => void) => Promise<PromptResponse>): Promise<PromptResponse> {
    if (!this.concurrent && this.active.size > 0) {
      throw new Error('ACP prompt already in progress')
    }
    const active = new AbortController()
    this.active.add(active)
    let waiting = false
    const setWaiting = (next: boolean): void => {
      if (waiting === next) {
        return
      }
      waiting = next
      this.waitingCount += next ? 1 : -1
    }
    // Synchronously release before a caller's received callback starts the next prompt.
    const release = (): void => {
      setWaiting(false)
      this.active.delete(active)
    }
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
          setWaiting(false)
          return await request(release)
        } catch (error) {
          if (transientProviderFailure(error) && transientAttempt < TRANSIENT_ATTEMPTS) {
            transientAttempt += 1
            setWaiting(true)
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
        setWaiting(true)
        await delayUnlessAborted(
          jitteredDelay(BUSY_BASE_MS, BUSY_CAP_MS, busyAttempt),
          active.signal
        )
      }
    } finally {
      release()
    }
  }

  cancel(): void {
    for (const active of this.active) {
      active.abort()
    }
  }

  close(error: Error): void {
    this.closedWith = error
    this.cancel()
  }
}
