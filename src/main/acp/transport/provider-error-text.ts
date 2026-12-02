/** Provider errors can carry a full HTML error page; keep the status and drop the page. */
const HTML_MARKER = /<!doctype html|<html[\s>]|<\/html>/i
const STATUS_TEXT = /\bStatus (\d{3})\b/
const RAW_STATUS = /raw_status_code['"]?\s*[:=]\s*(\d{3})/

export function sanitizeProviderErrorText(text: string): string {
  const trimmed = text.trim()
  const status = STATUS_TEXT.exec(trimmed)?.[1] ?? RAW_STATUS.exec(trimmed)?.[1]
  if (HTML_MARKER.test(trimmed)) {
    return status
      ? `The provider returned HTTP ${status}. This is a temporary upstream failure; retry the turn.`
      : 'The provider returned an HTML error page instead of a response. Retry the turn.'
  }
  if (/Response validation failed/i.test(trimmed) && status?.startsWith('5')) {
    return `The provider returned HTTP ${status} in a response Orca could not read. This is a temporary upstream failure; retry the turn.`
  }
  return trimmed
}
