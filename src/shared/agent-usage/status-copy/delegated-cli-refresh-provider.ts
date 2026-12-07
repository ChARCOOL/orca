import type { ProviderRateLimits } from '../rate-limits/rate-limit-types'
import type { UsageStatusCopySource } from './usage-error-copy'

export function getDelegatedCliRefreshProvider(
  p: UsageStatusCopySource
): Extract<ProviderRateLimits['provider'], 'grok' | 'kimi' | 'mistral-vibe'> | null {
  if (p.usageMetadata?.failureKind !== 'delegated-refresh-required') {
    return null
  }
  // Only these providers require a CLI-run credential rotation; Claude reports the same kind in-app.
  return p.provider === 'grok' || p.provider === 'kimi' || p.provider === 'mistral-vibe'
    ? p.provider
    : null
}
