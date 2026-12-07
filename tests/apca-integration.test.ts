import { describe, expect, it } from 'vitest'
import {
  buildApcaCompatMatrix,
  checkApcaContrast,
  generateApcaPalette,
  InvalidColorError,
  toApcaCSSTokens,
} from '../src/index.js'
import { apcaContrastHex } from '../src/math/apca.js'
import { parseHex } from '../src/input/parse.js'

const SHADES = ['100', '300', '600', '700', '800', '900'] as const

describe('generateApcaPalette — #3b82f6 white', () => {
  const result = generateApcaPalette('#3b82f6', 'white')

  it('carries the model tag and parsed source', () => {
    expect(result.model).toBe('apca')
    expect(result.sourceColor).toBe('#3b82f6')
    expect(result.theme).toBe('white')
  })

  it('exposes no contrast values on palette entries', () => {
    for (const s of SHADES) expect(Object.keys(result.palette[s]).sort()).toEqual(['hex', 'hsl', 'rgb'])
  })

  it('900 keeps hue instead of collapsing to black (lightness well above 0)', () => {
    expect(result.palette['900'].hsl.l).toBeGreaterThanOrEqual(8)
    expect(result.palette['900'].hsl.s).toBeGreaterThan(0)
  })

  it('every shade as text on the theme background has positive Lc', () => {
    for (const s of SHADES) expect(apcaContrastHex(result.palette[s].hex, parseHex('#ffffff'))).toBeGreaterThanOrEqual(0)
  })
})

describe('generateApcaPalette — #3b82f6 black', () => {
  const result = generateApcaPalette('#3b82f6', 'black')

  it('900 keeps hue instead of collapsing to white', () => {
    expect(result.palette['900'].hsl.l).toBeLessThanOrEqual(98)
    expect(result.palette['900'].hex).not.toBe('#ffffff')
  })

  it('every shade as text on black has negative Lc', () => {
    for (const s of SHADES) expect(apcaContrastHex(result.palette[s].hex, parseHex('#000000'))).toBeLessThanOrEqual(0)
  })
})

describe('generateApcaPalette — hue sweep', () => {
  const hues = Array.from({ length: 24 }, (_, i) => {
    const h = i * 15
    const channel = (n: number) => {
      const k = (n + h / 60) % 6
      return Math.round(255 * (0.6 - 0.5 * Math.max(0, Math.min(k, 4 - k, 1))))
    }
    return `#${[5, 3, 1].map((n) => channel(n).toString(16).padStart(2, '0')).join('')}`
  })

  for (const theme of ['white', 'black'] as const) {
    it(`700 anchors at |Lc| >= 75 and 900 keeps hue for every hue on ${theme}`, () => {
      const bg = parseHex(theme === 'white' ? '#ffffff' : '#000000')
      for (const hex of hues) {
        const { palette } = generateApcaPalette(hex, theme)
        expect(Math.abs(apcaContrastHex(palette['700'].hex, bg)), hex).toBeGreaterThanOrEqual(75)
        expect(palette['900'].hex, hex).not.toBe(theme === 'white' ? '#000000' : '#ffffff')
      }
    })

    it(`is deterministic on ${theme}`, () => {
      expect(generateApcaPalette(hues[3], theme)).toEqual(generateApcaPalette(hues[3], theme))
    })
  }
})

describe('generateApcaPalette — usage is directional', () => {
  it('usage lists every shade as text and never contains itself', () => {
    const { usage } = generateApcaPalette('#3b82f6', 'white')
    for (const s of SHADES) {
      const keys = Object.values(usage[s]).flat().map((e) => e.key)
      expect(keys).not.toContain(s)
    }
  })
})

describe('generateApcaPalette — input validation', () => {
  it('throws for invalid hex with the input in the message', () => {
    expect(() => generateApcaPalette('notacolor', 'white')).toThrow('notacolor')
  })

  it('accepts 3-char hex without #', () => {
    expect(generateApcaPalette('38f', 'white').sourceColor).toBe('#3388ff')
  })
})

describe('APCA — rgb / hsl input', () => {
  const fromHex = generateApcaPalette('#1f7a54', 'white')

  it('rgb string and object give the same palette as hex', () => {
    expect(generateApcaPalette('rgb(31, 122, 84)', 'white')).toEqual(fromHex)
    expect(generateApcaPalette({ r: 31, g: 122, b: 84 }, 'white')).toEqual(fromHex)
  })

  it('checkApcaContrast accepts hsl and rgb', () => {
    expect(checkApcaContrast('hsl(0, 0%, 0%)', { r: 255, g: 255, b: 255 })).toEqual(
      checkApcaContrast('#000000', '#ffffff'),
    )
  })

  it('throws InvalidColorError for out-of-range input', () => {
    expect(() => generateApcaPalette('rgb(300, 0, 0)', 'white')).toThrow(InvalidColorError)
    expect(() => checkApcaContrast('#000', 'nope')).toThrow(InvalidColorError)
  })

  it('exposes the compatibility matrix through the public API', () => {
    expect(Object.keys(buildApcaCompatMatrix(fromHex))).toEqual([...SHADES])
  })
})

describe('toApcaCSSTokens via index', () => {
  it('produces CSS for the result', () => {
    const css = toApcaCSSTokens(generateApcaPalette('#3b82f6', 'white'), 'ui')
    expect(css).toContain('--ui-700:')
  })
})
