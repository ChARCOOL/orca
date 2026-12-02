import { describe, expect, it } from 'vitest'
import { sanitizeProviderErrorText } from './provider-error-text'

describe('sanitizeProviderErrorText', () => {
  it('drops an HTML error page and keeps its status', () => {
    expect(
      sanitizeProviderErrorText(
        'API error occurred: Status 520 Content-Type "text/html; charset=UTF-8". Body: <!DOCTYPE html><html><head><title>mistral.ai | 520</title></head></html>'
      )
    ).toBe('The provider returned HTTP 520. This is a temporary upstream failure; retry the turn.')
  })

  it('explains a 5xx error envelope that arrived as a success', () => {
    expect(
      sanitizeProviderErrorText(
        "Response validation failed: 3 validation errors for Unmarshaller body.data.id input_value={'error': {'object': 'err...', 'raw_status_code': 502}}"
      )
    ).toBe(
      'The provider returned HTTP 502 in a response Orca could not read. This is a temporary upstream failure; retry the turn.'
    )
  })

  it('leaves an ordinary provider message alone', () => {
    expect(sanitizeProviderErrorText('The model is not available.')).toBe(
      'The model is not available.'
    )
  })
})
