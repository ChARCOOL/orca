import { RateLimitServiceFullCycleApplication } from './service-full-cycle-application'
import {
  startMistralVibeUsageFetch,
  type MistralVibeUsageHost
} from './service-mistral-vibe-usage-fetch'

/** Adds Mistral Vibe's budget read to every full usage cycle without touching the shared batch. */
export abstract class RateLimitServiceMistralVibeCycle extends RateLimitServiceFullCycleApplication {
  protected override async runFetchAllCycle(
    signal: AbortSignal,
    options?: { force?: boolean }
  ): Promise<void> {
    const task = startMistralVibeUsageFetch(
      this.mistralVibeUsageHost(),
      signal,
      options?.force === true
    )
    try {
      await super.runFetchAllCycle(signal, options)
    } finally {
      if (signal.aborted) {
        task.abort()
      }
    }
    const settled = task.promise ? await task.promise : null
    if (signal.aborted) {
      return
    }
    this.updateState({ ...this.state, mistralVibe: task.resolve(settled) })
  }

  private mistralVibeUsageHost(): MistralVibeUsageHost {
    return {
      isEnabled: () => this.isProviderUsageEnabled('mistral-vibe'),
      providerSignal: () => this.providerUsageAbortSignal('mistral-vibe'),
      getCurrent: () => this.state.mistralVibe,
      setCurrent: (mistralVibe) => this.updateState({ ...this.state, mistralVibe }),
      isRetryAfterHeld: (limits) => this.shouldSkipAutomatedFetch('mistral-vibe', limits),
      withFetchingStatus: (prev) => this.withFetchingStatus(prev, 'mistral-vibe'),
      applyStalePolicy: (fresh, prev) => this.applyStalePolicy(fresh, prev),
      trackFailureStreak: (reading) => this.trackActiveFailureStreak('mistral-vibe', reading)
    }
  }
}
