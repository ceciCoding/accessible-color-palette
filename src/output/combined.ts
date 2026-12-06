import { AA_LARGE, AA_NORMAL } from '../algorithm/thresholds.js'
import { contrastRatioHex } from '../math/contrast.js'
import { buildCompatMatrix } from './tokens.js'
import type {
  CombinedPaletteResult,
  CrossPair,
  CrossShadeUsage,
  CrossUsage,
  HexColor,
  Palette,
  PaletteResult,
  PaletteSeeds,
  SameStepEntry,
  ShadeKey,
  Theme,
} from '../types.js'
import type { PairingLevel } from './validation.js'

export const SHADE_KEYS: ShadeKey[] = ['100', '300', '600', '700', '800', '900']

const THEME_HEX = { white: '#ffffff', black: '#000000' } as const

// ─── Names and references (shared with the APCA variant) ─────────────────────

const NAME_PATTERN = /^[a-z][a-z0-9_-]*$/i
const RESERVED_NAMES = new Set(['white', 'black', 'theme'])

// Returns the seeds as ordered [name, hex] entries, or throws. Names are the
// namespace of every reference ("accent.700"), so they must be unambiguous:
// no dots, and never the words a background can already be called.
export function parseSeeds(seeds: PaletteSeeds): Array<[string, string]> {
  const entries = Object.entries(seeds)

  if (entries.length < 2) {
    throw new Error(
      'Combining palettes needs at least two named seed colors, e.g. { primary: "#1f7a54", accent: "#c2410c" }'
    )
  }

  for (const [name] of entries) {
    if (!NAME_PATTERN.test(name) || RESERVED_NAMES.has(name.toLowerCase())) {
      throw new Error(
        `Invalid palette name: "${name}" — use letters, digits, "-" or "_", starting with a letter. "white", "black" and "theme" are reserved`
      )
    }
  }

  return entries
}

export type ResolvedRef = { ok: true; hex: HexColor } | { ok: false; reason: string }

// Resolves "name.shade" (or the theme background, when allowed) to a hex.
export function resolveRef(
  ref: string,
  palettes: Record<string, { palette: Palette }>,
  theme: Theme,
  allowTheme: boolean
): ResolvedRef {
  const names = Object.keys(palettes)
  const example = `${names[0]}.700`

  if (ref === 'white' || ref === 'black') {
    if (!allowTheme) {
      return { ok: false, reason: `"${ref}" is a background, not a text color — use a shade reference like "${example}"` }
    }
    if (ref !== theme) {
      return { ok: false, reason: `"${ref}" is not the background of this ${theme}-theme combination — use "${theme}"` }
    }
    return { ok: true, hex: THEME_HEX[theme] as HexColor }
  }

  const dot = ref.indexOf('.')
  const name = dot === -1 ? '' : ref.slice(0, dot)
  const key = dot === -1 ? '' : ref.slice(dot + 1)

  if (dot === -1) {
    return {
      ok: false,
      reason: `"${ref}" is not a valid reference — combined pairings use "<palette>.<shade>", e.g. "${example}"`,
    }
  }

  const entry = Object.hasOwn(palettes, name) ? palettes[name] : undefined
  if (!entry) {
    return { ok: false, reason: `"${name}" is not a palette in this combination — use one of: ${names.join(', ')}` }
  }

  if (!(SHADE_KEYS as string[]).includes(key)) {
    return { ok: false, reason: `"${key}" is not a valid shade key — use 100, 300, 600, 700, 800, or 900` }
  }

  return { ok: true, hex: entry.palette[key as ShadeKey].hex }
}

// Every unordered pair of palette names, in declaration order.
export function namePairs(names: string[]): Array<[string, string]> {
  return names.flatMap((a, i) => names.slice(i + 1).map((b): [string, string] => [a, b]))
}

// ─── WCAG 2.2 AA ─────────────────────────────────────────────────────────────

// The cross-palette pairs are MEASURED, never inferred from each palette's own
// matrix. Two palettes hit the same luminance targets only approximately, and
// the in-palette pairs sit a hair above the thresholds by construction — so
// "700 on 100" can pass inside a palette and miss across two of them.
export function buildCrossUsage(palettes: Record<string, PaletteResult>): CrossUsage {
  const names = Object.keys(palettes)
  const cross: CrossUsage = {}

  for (const name of names) {
    const own = palettes[name]!.palette
    const shades = {} as Record<ShadeKey, CrossShadeUsage>

    for (const text of SHADE_KEYS) {
      const normalText: CrossPair[] = []
      const largeText: CrossPair[] = []

      for (const other of names) {
        if (other === name) continue

        for (const bg of SHADE_KEYS) {
          const hex = palettes[other]!.palette[bg].hex
          const ratio = contrastRatioHex(own[text].hex, hex)
          const pair: CrossPair = { palette: other, key: bg, hex, ratio }
          if (ratio >= AA_NORMAL) normalText.push(pair)
          else if (ratio >= AA_LARGE) largeText.push(pair)
        }
      }

      shades[text] = { hex: own[text].hex, normalText, largeText }
    }

    cross[name] = shades
  }

  return cross
}

export function buildSameStep(palettes: Record<string, PaletteResult>): SameStepEntry[] {
  return namePairs(Object.keys(palettes)).flatMap(([a, b]) =>
    SHADE_KEYS.map((key): SameStepEntry => {
      const hexA = palettes[a]!.palette[key].hex
      const hexB = palettes[b]!.palette[key].hex
      const ratio = contrastRatioHex(hexA, hexB)
      return { key, palettes: [a, b], hexes: [hexA, hexB], ratio, distinguishableByLightness: ratio >= AA_LARGE }
    })
  )
}

// ─── Compatibility JSON ──────────────────────────────────────────────────────

export type CombinedShadeCompat = {
  hex: string
  bodyText: string[]
  largeText: string[]
  crossBodyText: string[]
  crossLargeText: string[]
  bgOnly: boolean
}

export type CombinedCompat = Record<string, { source: string; shades: Record<ShadeKey, CombinedShadeCompat> }>

const crossLabel = (pair: { palette: string; key: ShadeKey }): string => `${pair.palette}.${pair.key}`

// Compact form: each shade AS TEXT → background labels. `bodyText`/`largeText`
// are backgrounds in the same palette (plus the theme); the `cross*` lists are
// shades of the other palettes, written "<palette>.<shade>".
export function buildCombinedCompat(result: CombinedPaletteResult): CombinedCompat {
  const compat: CombinedCompat = {}

  for (const [name, single] of Object.entries(result.palettes)) {
    const own = buildCompatMatrix(single)
    const shades = {} as Record<ShadeKey, CombinedShadeCompat>

    for (const shade of SHADE_KEYS) {
      const { normalText, largeText } = result.cross[name]![shade]
      const crossBodyText = [...normalText].sort((a, b) => b.ratio - a.ratio).map(crossLabel)
      const crossLargeText = largeText.map(crossLabel)

      shades[shade] = {
        hex: own[shade].hex,
        bodyText: own[shade].bodyText,
        largeText: own[shade].largeText,
        crossBodyText,
        crossLargeText,
        bgOnly: own[shade].bgOnly && crossBodyText.length === 0 && crossLargeText.length === 0,
      }
    }

    compat[name] = { source: single.sourceColor, shades }
  }

  return compat
}

// ─── Validation ──────────────────────────────────────────────────────────────

export interface CombinedPairingResult {
  foreground: string
  background: string
  level: PairingLevel
  ratio?: number
  foregroundHex?: string
  backgroundHex?: string
  message: string
}

export interface CombinedValidationReport {
  summary: string
  allPass: boolean
  pairings: CombinedPairingResult[]
}

// Validates pairings across (or inside) the combined palettes. References are
// "<palette>.<shade>"; the background may also be the theme ("white"/"black").
export function validateCombinedPairings(
  result: CombinedPaletteResult,
  pairings: Array<{ foreground: string; background: string }>
): CombinedValidationReport {
  const results: CombinedPairingResult[] = pairings.map(({ foreground, background }) => {
    const fg = resolveRef(foreground, result.palettes, result.theme, false)
    if (!fg.ok) return { foreground, background, level: 'invalid', message: fg.reason }

    const bg = resolveRef(background, result.palettes, result.theme, true)
    if (!bg.ok) return { foreground, background, level: 'invalid', message: bg.reason }

    const ratio = contrastRatioHex(fg.hex, bg.hex)
    const base = { foreground, background, ratio, foregroundHex: fg.hex, backgroundHex: bg.hex }
    const label = `${foreground} on ${background}: ${ratio.toFixed(2)}:1`

    if (ratio >= AA_NORMAL) {
      return { ...base, level: 'aa-normal', message: `✓ ${label} — AA normal (≥4.5:1), safe for any font size` }
    }

    if (ratio >= AA_LARGE) {
      return {
        ...base,
        level: 'aa-large',
        message: `⚠ ${label} — AA large text only (3:1–4.5:1), requires ≥24px or ≥18.67px bold`,
      }
    }

    return { ...base, level: 'fail', message: `✗ ${label} — FAILS WCAG AA` }
  })

  const allPass = results.every((r) => r.level === 'aa-normal' || r.level === 'aa-large')

  return {
    summary: allPass
      ? '✓ All pairings pass WCAG AA'
      : '✗ One or more pairings fail WCAG AA — fix before writing CSS',
    allPass,
    pairings: results,
  }
}
