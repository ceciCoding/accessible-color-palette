import { describe, expect, it } from 'vitest'
import { combineApcaPalettes, generateApcaPalette, validateCombinedApcaPairings } from '../../src/index.js'
import { buildApcaCombinedCompat } from '../../src/output/apca-combined.js'
import { apcaContrastHex } from '../../src/math/apca.js'
import { classifyLc } from '../../src/algorithm/apca/thresholds.js'
import type { ApcaCrossShadeUsage, ShadeKey } from '../../src/types.js'

const SHADE_KEYS: ShadeKey[] = ['100', '300', '600', '700', '800', '900']
const FIELD_LEVEL = {
  preferredText: 'preferred-text',
  bodyText: 'body-text',
  contentText: 'content-text',
  largeText: 'large-text',
  nonText: 'non-text',
} as const
const FIELDS = Object.keys(FIELD_LEVEL) as Array<keyof typeof FIELD_LEVEL>

const result = combineApcaPalettes({ primary: '#1f7a54', accent: '#c2410c' }, 'white')

const levelIn = (usage: ApcaCrossShadeUsage, key: ShadeKey): string =>
  FIELDS.map((f) => (usage[f].some((p) => p.key === key) ? FIELD_LEVEL[f] : null)).find(Boolean) ?? 'fail'

describe('combineApcaPalettes', () => {
  it('returns each palette exactly as generateApcaPalette would', () => {
    expect(result.model).toBe('apca')
    expect(result.palettes['primary']).toEqual(generateApcaPalette('#1f7a54', 'white'))
    expect(result.palettes['accent']).toEqual(generateApcaPalette('#c2410c', 'white'))
  })

  it('every cross pair is the directional Lc of text on background, in its own bucket', () => {
    for (const shade of SHADE_KEYS) {
      const usage = result.cross['primary']![shade]
      for (const field of FIELDS) {
        for (const pair of usage[field]) {
          expect(pair.palette).toBe('accent')
          expect(pair.lc).toBe(apcaContrastHex(usage.hex, pair.hex))
          expect(classifyLc(pair.lc)).toBe(FIELD_LEVEL[field])
        }
      }
    }
  })

  it('is directional: dark-on-light is positive, the reverse is negative', () => {
    const darkOnLight = result.cross['primary']!['900'].preferredText
      .concat(result.cross['primary']!['900'].bodyText)
      .find((p) => p.key === '100')
    expect(darkOnLight?.lc).toBeGreaterThan(0)

    const lightOnDark = FIELDS.flatMap((f) => result.cross['accent']!['100'][f]).find((p) => p.key === '900')
    expect(lightOnDark?.lc).toBeLessThan(0)
  })

  it('sameStep reports palettes at the same step as not distinguishable by lightness', () => {
    expect(result.sameStep).toHaveLength(SHADE_KEYS.length)
    for (const entry of result.sameStep) {
      expect(Math.abs(entry.lc)).toBeLessThan(15)
      expect(entry.distinguishableByLightness).toBe(false)
    }
  })

  it('validates seeds like the WCAG variant', () => {
    expect(() => combineApcaPalettes({ primary: '#1f7a54' }, 'white')).toThrow(/at least two/)
    expect(() => combineApcaPalettes({ primary: '#1f7a54', white: '#c2410c' }, 'white')).toThrow(/Invalid palette name/)
  })
})

describe('buildApcaCombinedCompat', () => {
  const compat = buildApcaCombinedCompat(result)

  it('labels cross backgrounds as "<palette>.<shade>" and keeps the in-palette lists', () => {
    const shade = compat['primary']!.shades['900']
    const cross = [...shade.crossPreferredText, ...shade.crossBodyText]
    expect(cross).toContain('accent.100')
    expect(shade.preferredText).toContain('white')
  })
})

describe('validateCombinedApcaPairings', () => {
  it('agrees with the cross usage for every ordered pair of shades', () => {
    for (const text of SHADE_KEYS) {
      for (const bg of SHADE_KEYS) {
        const { level } = validateCombinedApcaPairings(result, [
          { foreground: `primary.${text}`, background: `accent.${bg}` },
        ]).pairings[0]!
        expect(level).toBe(levelIn(result.cross['primary']![text], bg))
      }
    }
  })

  it('passes a body-text cross pairing and reports the signed Lc', () => {
    const report = validateCombinedApcaPairings(result, [{ foreground: 'accent.900', background: 'primary.100' }])
    expect(report.allPass).toBe(true)
    expect(report.pairings[0]!.lc).toBeGreaterThan(75)
  })

  it('blocks non-text levels, same-step pairs and bad references', () => {
    const report = validateCombinedApcaPairings(result, [
      { foreground: 'accent.700', background: 'primary.700' },
      { foreground: '700', background: 'white' },
    ])
    expect(report.allPass).toBe(false)
    expect(report.pairings[0]!.level).toBe('fail')
    expect(report.pairings[1]!.level).toBe('invalid')
  })
})
