import type { ProviderRateLimits } from '../../../shared/agent-usage/rate-limits/rate-limit-types'
import { providerDisabledUsageSnapshot } from './disabled-usage-snapshot'
import { hasKnownProvenanceChange, withoutResetWindows } from './service-result-policy'
import {
  settleSiblingProviderFetch,
  settleSiblingProviderResult,
  type SettledProviderResult
} from './service-sibling-provider-result'

export type MistralVibeUsageHost = {
  isEnabled: () => boolean
  providerSignal: () => AbortSignal
  getCurrent: () => ProviderRateLimits | null
  setCurrent: (mistralVibe: ProviderRateLimits | null) => void
  /** Mistral answers 429 with Retry-After; an automated cycle must not extend that hold. */
  isRetryAfterHeld: (limits: ProviderRateLimits | null) => boolean
  withFetchingStatus: (previous: ProviderRateLimits | null) => ProviderRateLimits
  applyStalePolicy: (
    fresh: ProviderRateLimits,
    previous: ProviderRateLimits | null
  ) => ProviderRateLimits
  trackFailureStreak: (reading: ProviderRateLimits) => void
}

export type MistralVibeUsageFetchTask = {
  /** Null when the cycle makes no request: disabled, or held by Retry-After. */
  promise: Promise<SettledProviderResult> | null
  abort: () => void
  resolve: (settled: SettledProviderResult | null) => ProviderRateLimits | null
}

/** Runs beside a full usage cycle and publishes on its own, like Copilot's slot. */
export function startMistralVibeUsageFetch(
  host: MistralVibeUsageHost,
  signal: AbortSignal,
  force: boolean
): MistralVibeUsageFetchTask {
  const enabledAtStart = host.isEnabled()
  const providerSignal = host.providerSignal()
  const previous = host.getCurrent()
  const held = !force && host.isRetryAfterHeld(previous)
  const cycle = new AbortController()
  const fetchSignal = AbortSignal.any([signal, providerSignal, cycle.signal])
  if (!enabledAtStart) {
    host.setCurrent(providerDisabledUsageSnapshot('mistral-vibe'))
  } else if (!held) {
    // A held slot keeps its reading; a fetching status would never settle.
    host.setCurrent(host.withFetchingStatus(previous))
  }
  const promise =
    enabledAtStart && !held
      ? settleSiblingProviderFetch(
          import('../providers/mistral-vibe/mistral-vibe-usage-fetcher').then(
            ({ fetchMistralVibeRateLimits }) => fetchMistralVibeRateLimits({ signal: fetchSignal })
          )
        )
      : null
  return {
    promise,
    abort: () => cycle.abort(),
    resolve: (settled) => {
      const enabledNow = host.isEnabled()
      if (!enabledNow) {
        return providerDisabledUsageSnapshot('mistral-vibe')
      }
      const current = host.getCurrent()
      if (!settled || !enabledAtStart || providerSignal.aborted) {
        // A Retry-After hold can outlast the month; drop windows whose reset already passed.
        return current && withoutResetWindows(current, Date.now())
      }
      const mistralVibe = settleSiblingProviderResult('mistral-vibe', settled)
      host.trackFailureStreak(mistralVibe)
      // A different credential's reading must not stand in for this one's failure.
      return hasKnownProvenanceChange(previous, mistralVibe)
        ? mistralVibe
        : host.applyStalePolicy(mistralVibe, previous)
    }
  }
}
