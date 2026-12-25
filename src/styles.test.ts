import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// Vitest stubs CSS imports (even ?raw) to empty, so read the file itself.
const css = readFileSync(join(process.cwd(), 'src/index.css'), 'utf8')

/** The declarations of the first rule whose selector is exactly `selector`. */
function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const m = css.match(new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`))
  if (!m) throw new Error(`no CSS rule for ${selector}`)
  return m[1]!
}

// jsdom has no layout, so these guard the declarations that keep the PA request builder inside a
// 375px phone screen. Regression: 2026-11-22, the builder was 519px wide on an iPhone because its
// grid track sized to the nowrap action buttons.
describe('PA request builder fits a phone screen', () => {
  it('uses a shrinkable grid track', () => {
    expect(rule('.pa-builder')).toMatch(/grid-template-columns:\s*minmax\(0,\s*1fr\)/)
    expect(rule('.pa-builder')).toMatch(/min-width:\s*0/)
  })

  it('lets the sticky action bar wrap', () => {
    expect(rule('.pa-builder__actions')).toMatch(/flex-wrap:\s*wrap/)
  })
})

// The per-medication tile map must fit a 375px phone: 11 shrinkable columns, never a fixed width.
describe('medication tile map fits a phone screen', () => {
  it('uses shrinkable grid tracks and square tiles with no min-height', () => {
    expect(rule('.us-map')).toMatch(/grid-template-columns:\s*repeat\(11,\s*minmax\(0,\s*1fr\)\)/)
    expect(rule('.med-map .us-tile')).toMatch(/min-height:\s*0/)
    expect(rule('.med-map .us-tile')).toMatch(/aspect-ratio:\s*1/)
  })
  it('hides the confetti under reduced motion', () => {
    expect(css).toMatch(/prefers-reduced-motion:\s*reduce\)\s*\{\s*\.confetti\s*\{\s*display:\s*none/)
  })
})

// docs/runbooks/design.md, "Type": one scale, two weights, no capitals, mono only for a value the
// user types or copies. Measured 2026-12-23 before these rules: 16 sizes and 20 uppercase rules.
describe('type rules', () => {
  const declarations = [...css.matchAll(/([a-z-]+)\s*:\s*([^;{}]+)[;}]/g)].map((m) => ({ prop: m[1]!, value: m[2]!.trim() }))

  it('reads the stylesheet', () => {
    expect(declarations.length).toBeGreaterThan(1000)
  })

  it('writes every font size as a scale token', () => {
    const sizes = declarations.filter((d) => d.prop === 'font-size').map((d) => d.value)
    const offScale = sizes.filter((v) => !/^var\(--fs-[1-6]\)$/.test(v))
    // The wordmark and the map's star are the two sizes that scale with their container.
    expect(offScale).toEqual(['clamp(30px, 7vw, 36px)', '.8em'])
    const shorthand = declarations.filter((d) => d.prop === 'font' && d.value !== 'inherit').map((d) => d.value)
    expect(shorthand.filter((v) => !/var\(--fs-[1-6]\)/.test(v))).toEqual(['600 clamp(9px,2.6vw,14px)/1 var(--font-sans)'])
  })

  // Regression 2026-12-25: the plan cards under "By medication" rendered their h3 at 18.72px.
  it('sizes the medication card title from the scale', () => {
    expect(rule('.med-card h3')).toMatch(/var\(--fs-4\)/)
  })

  it('uses two weights', () => {
    const weights = new Set(declarations.filter((d) => d.prop === 'font-weight').map((d) => d.value))
    for (const d of declarations) if (d.prop === 'font' && /^\d{3}\b/.test(d.value)) weights.add(d.value.slice(0, 3))
    expect([...weights].sort()).toEqual(['400', '600'])
  })

  // An <h4> with no rule of its own took the browser's 700 ("What to do next", "Sources").
  it('overrides the browser bold on headings and bold text', () => {
    expect(css).toMatch(/h1,\s*h2,\s*h3,\s*h4,\s*h5,\s*h6,\s*b,\s*strong\s*\{\s*font-weight:\s*600/)
  })

  it('has no capitals and no letter-spacing', () => {
    const upper = declarations.filter((d) => d.prop === 'text-transform' && d.value === 'uppercase')
    // .panel-cite::first-letter capitalises "source"; that is one letter, not a label in capitals.
    expect(upper.length).toBe(1)
    expect(css).toMatch(/\.panel-cite::first-letter\s*\{\s*text-transform:\s*uppercase/)
    expect(declarations.filter((d) => d.prop === 'letter-spacing')).toEqual([])
  })

  it('keeps mono to values the user types or copies', () => {
    const mono = [...css.matchAll(/(?:^|\n)([^{}\n]+?)\s*\{[^}]*font-family:\s*var\(--font-mono\)/g)].map((m) => m[1]!.trim())
    expect(mono.sort()).toEqual(['.appeal-panel__field', '.mono', '.pa-builder__send-line', '.sig__field'])
  })

  it('gives every expander the one shared look', () => {
    expect(rule('summary')).toMatch(/color:\s*var\(--accent-deep\)/)
    expect(css).toMatch(/summary::before\s*\{\s*content:\s*"▸"/)
  })
})
