import { describe, expect, it } from 'vitest'
import { bundledSkillNames, requestedBundledSkillName } from './bundled-skill-names'

describe('bundledSkillNames', () => {
  it('includes former spellings of a renamed bundled skill', () => {
    expect(bundledSkillNames('orca-computer-use')).toEqual(['orca-computer-use', 'computer-use'])
    expect(bundledSkillNames('computer-use')).toEqual(['computer-use', 'orca-computer-use'])
  })

  // A user skill named like an Object.prototype member used to throw "is not iterable"
  // and fail the whole skills scan, so the composer showed "Couldn't load skills".
  it.each(['constructor', 'toString', 'hasOwnProperty', 'valueOf', '__proto__'])(
    'returns only the name for a skill called %s',
    (name) => {
      expect(bundledSkillNames(name)).toEqual([name])
    }
  )
})

describe('requestedBundledSkillName', () => {
  it('maps to the spelling an older client requested', () => {
    expect(requestedBundledSkillName('orca-computer-use', ['computer-use'])).toBe('computer-use')
  })

  it('keeps a prototype-member name unchanged', () => {
    expect(requestedBundledSkillName('constructor', ['other'])).toBe('constructor')
  })
})
