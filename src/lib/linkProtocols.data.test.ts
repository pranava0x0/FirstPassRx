// The app puts these strings straight into href. A `javascript:` or `data:` value in a data file
// would run or render on click, and a bare host would resolve as a path on this site.
import { describe, expect, it } from 'vitest'
import formulary from '../data/formulary.json'
import stateRules from '../data/pa-state-rules.json'

/** Every non-null value under a key ending in "url" (url, formularyUrl, paPolicyUrl, formUrl, appealUrl). */
function links(value: unknown, at: string, out: { at: string; key: string; url: unknown }[] = []) {
  if (value && typeof value === 'object')
    for (const [key, child] of Object.entries(value)) {
      if (/url$/i.test(key)) {
        if (child !== null) out.push({ at: `${at}.${key}`, key, url: child })
      } else links(child, `${at}.${key}`, out)
    }
  return out
}

const isWebLink = (url: unknown) => typeof url === 'string' && /^https?:\/\//i.test(url) && URL.canParse(url)

describe('every data link is http(s)', () => {
  it.each([
    ['formulary.json', formulary, ['url', 'formularyUrl', 'paPolicyUrl']],
    ['pa-state-rules.json', stateRules, ['url', 'formUrl', 'appealUrl']],
  ])('%s', (name, data, expected) => {
    const found = links(data, name)
    // the walk reached each kind of link, so an empty result cannot pass
    for (const key of expected) expect(found.some((l) => l.key === key), key).toBe(true)
    expect(found.filter((l) => !isWebLink(l.url)).map((l) => `${l.at}: ${String(l.url)}`)).toEqual([])
  })

  it('rejects other schemes and bare hosts', () => {
    for (const url of ['javascript:alert(1)', 'data:text/html,x', 'www.example.gov/pdl.pdf', 'https://', '']) expect(isWebLink(url), url).toBe(false)
  })
})
