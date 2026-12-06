import { describe, expect, it } from 'vitest'
import { combinePalettes, generatePalette, validateCombinedPairings, validatePairings } from '../../src/index.js'
import { buildCombinedCompat } from '../../src/output/combined.js'
import { contrastRatioHex } from '../../src/math/contrast.js'
import type { ShadeKey } from '../../src/types.js'

const SHADE_KEYS: ShadeKey[] = ['100', '300', '600', '700', '800', '900']

const seeds = { primary: '#1f7a54', accent: '#c2410c' }
const result = combinePalettes(seeds, 'white')

describe('combinePalettes', () => {
  it('returns each palette exactly as generatePalette would', () => {
    expect(result.palettes['primary']).toEqual(generatePalette('#1f7a54', 'white'))
    expect(result.palettes['accent']).toEqual(generatePalette('#c2410c', 'white'))
  })

  it('keeps the declaration order of the seeds', () => {
    expect(Object.keys(result.palettes)).toEqual(['primary', 'accent'])
  })

  it('cross usage only lists shades of OTHER palettes', () => {
    for (const shade of SHADE_KEYS) {
      const { normalText, largeText } = result.cross['primary']![shade]
      for (const pair of [...normalText, ...largeText]) expect(pair.palette).toBe('accent')
    }
  })

  it('every cross pair carries the measured ratio between the two hexes', () => {
    for (const shade of SHADE_KEYS) {
      const usage = result.cross['primary']![shade]
      for (const pair of [...usage.normalText, ...usage.largeText]) {
        expect(pair.ratio).toBe(contrastRatioHex(usage.hex, pair.hex))
        expect(pair.hex).toBe(result.palettes['accent']!.palette[pair.key].hex)
      }
    }
  })

  it('normalText pairs meet the real WCAG threshold, largeText sit between 3 and 4.6', () => {
    for (const name of ['primary', 'accent']) {
      for (const shade of SHADE_KEYS) {
        const usage = result.cross[name]![shade]
        for (const pair of usage.normalText) expect(pair.ratio).toBeGreaterThanOrEqual(4.5)
        for (const pair of usage.largeText) {
          expect(pair.ratio).toBeGreaterThanOrEqual(3)
          expect(pair.ratio).toBeLessThan(4.6)
        }
      }
    }
  })

  it('never lists a same-step swatch of another palette as a text background', () => {
    for (const shade of SHADE_KEYS) {
      const usage = result.cross['primary']![shade]
      const keys = [...usage.normalText, ...usage.largeText].map((p) => p.key)
      expect(keys).not.toContain(shade)
    }
  })

  it('supports more than two palettes', () => {
    const three = combinePalettes({ primary: '#1f7a54', accent: '#c2410c', info: '#2563eb' }, 'white')
    const palettes = new Set(three.cross['primary']!['900'].normalText.map((p) => p.palette))
    expect(palettes).toEqual(new Set(['accent', 'info']))
    expect(three.sameStep).toHaveLength(3 * SHADE_KEYS.length)
  })

  it('works on the black theme', () => {
    const dark = combinePalettes(seeds, 'black')
    expect(dark.theme).toBe('black')
    expect(dark.palettes['primary']).toEqual(generatePalette('#1f7a54', 'black'))
  })
})

describe('combinePalettes — cross pairs are measured, not inferred', () => {
  // 900 on 600 is body text inside the violet palette, but the green 600 is a
  // touch lighter: the same step pair across palettes is large-text only.
  const drift = combinePalettes({ violet: '#401693', green: '#386006' }, 'white')

  it('the pairing passes as body text inside one palette', () => {
    const own = validatePairings(drift.palettes['violet']!, [{ foreground: '900', background: '600' }])
    expect(own.pairings[0]!.level).toBe('aa-normal')
  })

  it('and is only large text across the two palettes', () => {
    const body = drift.cross['violet']!['900'].normalText.map((p) => p.key)
    const large = drift.cross['violet']!['900'].largeText.map((p) => p.key)
    expect(body).not.toContain('600')
    expect(large).toContain('600')
  })
})

describe('combinePalettes — sameStep', () => {
  it('has one entry per step per pair of palettes', () => {
    expect(result.sameStep).toHaveLength(SHADE_KEYS.length)
    expect(result.sameStep.map((e) => e.key)).toEqual(SHADE_KEYS)
    expect(result.sameStep[0]!.palettes).toEqual(['primary', 'accent'])
  })

  it('two palettes at the same step are not distinguishable by lightness', () => {
    for (const entry of result.sameStep) {
      expect(entry.ratio).toBe(contrastRatioHex(entry.hexes[0], entry.hexes[1]))
      expect(entry.ratio).toBeLessThan(3)
      expect(entry.distinguishableByLightness).toBe(false)
    }
  })
})

describe('combinePalettes — seed validation', () => {
  it('throws with fewer than two palettes', () => {
    expect(() => combinePalettes({ primary: '#1f7a54' }, 'white')).toThrow(/at least two/)
  })

  it.each(['white', 'Black', 'theme', 'my.color', '2nd', '', 'with space'])('rejects the name "%s"', (name) => {
    expect(() => combinePalettes({ primary: '#1f7a54', [name]: '#c2410c' }, 'white')).toThrow(/Invalid palette name/)
  })

  it('throws on an invalid hex', () => {
    expect(() => combinePalettes({ primary: '#1f7a54', accent: 'nope' }, 'white')).toThrow(/Invalid hex color/)
  })
})

describe('buildCombinedCompat', () => {
  const compat = buildCombinedCompat(result)

  it('labels cross backgrounds as "<palette>.<shade>"', () => {
    expect(compat['primary']!.shades['900'].crossBodyText).toContain('accent.100')
    for (const label of compat['accent']!.shades['900'].crossBodyText) expect(label).toMatch(/^primary\.\d{3}$/)
  })

  it('keeps the in-palette lists untouched', () => {
    expect(compat['primary']!.shades['700'].bodyText).toContain('white')
    expect(compat['primary']!.source).toBe('#1f7a54')
  })
})

describe('validateCombinedPairings', () => {
  it('passes a cross pairing listed as body text', () => {
    const report = validateCombinedPairings(result, [{ foreground: 'accent.900', background: 'primary.100' }])
    expect(report.allPass).toBe(true)
    expect(report.pairings[0]!.level).toBe('aa-normal')
    expect(report.pairings[0]!.foregroundHex).toBe(result.palettes['accent']!.palette['900'].hex)
    expect(report.pairings[0]!.backgroundHex).toBe(result.palettes['primary']!.palette['100'].hex)
  })

  it('agrees with the cross usage for every pair of shades', () => {
    for (const text of SHADE_KEYS) {
      const usage = result.cross['primary']![text]
      for (const bg of SHADE_KEYS) {
        const { level } = validateCombinedPairings(result, [
          { foreground: `primary.${text}`, background: `accent.${bg}` },
        ]).pairings[0]!
        const expected = usage.normalText.some((p) => p.key === bg)
          ? 'aa-normal'
          : usage.largeText.some((p) => p.key === bg)
            ? 'aa-large'
            : 'fail'
        expect(level).toBe(expected)
      }
    }
  })

  it('fails two palettes at the same step', () => {
    const report = validateCombinedPairings(result, [{ foreground: 'accent.700', background: 'primary.700' }])
    expect(report.allPass).toBe(false)
    expect(report.pairings[0]!.level).toBe('fail')
  })

  it('accepts the theme as background and in-palette pairings', () => {
    const report = validateCombinedPairings(result, [
      { foreground: 'accent.700', background: 'white' },
      { foreground: 'primary.800', background: 'primary.100' },
    ])
    expect(report.allPass).toBe(true)
  })

  it.each([
    ['700', 'white', /<palette>\.<shade>/],
    ['brand.700', 'white', /not a palette/],
    ['accent.500', 'white', /not a valid shade key/],
    ['white', 'accent.900', /not a text color/],
    ['accent.700', 'black', /not the background/],
    ['accent.700', 'constructor.100', /not a palette/],
  ])('marks %s on %s as invalid', (foreground, background, reason) => {
    const report = validateCombinedPairings(result, [{ foreground, background }])
    expect(report.allPass).toBe(false)
    expect(report.pairings[0]!.level).toBe('invalid')
    expect(report.pairings[0]!.message).toMatch(reason)
  })

  it('one failing pairing blocks the whole report', () => {
    const report = validateCombinedPairings(result, [
      { foreground: 'accent.900', background: 'primary.100' },
      { foreground: 'accent.100', background: 'primary.100' },
    ])
    expect(report.allPass).toBe(false)
    expect(report.summary).toContain('✗')
  })
})
