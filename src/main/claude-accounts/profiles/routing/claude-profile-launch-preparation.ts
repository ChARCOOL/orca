import { access, lstat } from 'node:fs/promises'
import { claudeProfileMarkerPath, type ClaudeProfileDescriptor } from '../claude-profile-paths'
import type { ClaudeProfileSetupReport } from '../setup/claude-profile-setup'
import { claudeProfileSetupFailed } from './claude-profile-launch-errors'

/** First construction requires setup; a prepared profile keeps its existing bounded refresh behavior. */
export async function prepareClaudeProfileForLaunch(
  profile: ClaudeProfileDescriptor,
  setUp: (profile: ClaudeProfileDescriptor) => Promise<ClaudeProfileSetupReport>,
  waitMs = 5_000
): Promise<void> {
  const homeIsFolder = await lstat(profile.home).then(
    (stats) => stats.isDirectory(),
    () => false
  )
  const marked = await access(claudeProfileMarkerPath(profile)).then(
    () => true,
    () => false
  )
  if (!homeIsFolder || !marked) {
    const report = await setUp(profile).catch(() => null)
    if (report?.outcome !== 'prepared') {
      throw claudeProfileSetupFailed()
    }
    return
  }
  const refresh = setUp(profile).catch((error: unknown) => {
    console.warn('[claude-profile] Account refresh failed:', error)
  })
  await Promise.race([refresh, new Promise((resolve) => setTimeout(resolve, waitMs).unref())])
}
