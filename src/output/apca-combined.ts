import { classifyLc, isTextLevel, LC_NON_TEXT } from '../algorithm/apca/thresholds.js'
import { apcaContrastHex } from '../math/apca.js'
import { buildApcaCompatMatrix } from './apca-tokens.js'
import { LEVEL_TEXT } from './apca-validation.js'
import type { ApcaPairingLevel } from './apca-validation.js'
import { namePairs, resolveRef, SHADE_KEYS } from './combined.js'
import type {
  ApcaCombinedPaletteResult,
  ApcaCrossPair,
  ApcaCrossShadeUsage,
  ApcaCrossUsage,
  ApcaLevel,
  ApcaPaletteResult,
  ApcaSameStepEntry,
  HexColor,
  ShadeKey,
} from '../types.js'

type Bucket = Exclude<ApcaLevel, 'fail'>
type BucketField = keyof Omit<ApcaCrossShadeUsage, 'hex'>

const BUCKET_FIELD: Record<Bucket, BucketField> = {
  'preferred-text': 'preferredText',
  'body-text': 'bodyText',
  'content-text': 'contentText',
  'large-text': 'largeText',
  'non-text': 'nonText',
}

const BUCKET_FIELDS: BucketField[] = ['preferredText', 'bodyText', 'contentText', 'largeText', 'nonText']

const emptyUsage = (hex: HexColor): ApcaCrossShadeUsage => ({
  hex,
  preferredText: [],
  bodyText: [],
  contentText: [],
  largeText: [],
  nonText: [],
})

// cross[name][shade] = that shade AS TEXT on the shades of the other palettes.
// Directional, and measured pair by pair — see the note in combined.ts.
export function buildApcaCrossUsage(palettes: Record<string, ApcaPaletteResult>): ApcaCrossUsage {
  const names = Object.keys(palettes)
  const cross: ApcaCrossUsage = {}

  for (const name of names) {
    const own = palettes[name]!.palette
    const shades = {} as Record<ShadeKey, ApcaCrossShadeUsage>

    for (const text of SHADE_KEYS) {
      const usage = emptyUsage(own[text].hex)

      for (const other of names) {
        if (other === name) continue

        for (const bg of SHADE_KEYS) {
          const hex = palettes[other]!.palette[bg].hex
          const lc = apcaContrastHex(own[text].hex, hex)
          const level = classifyLc(lc)
          if (level === 'fail') continue

          const pair: ApcaCrossPair = { palette: other, key: bg, hex, lc }
          usage[BUCKET_FIELD[level]].push(pair)
        }
      }

      shades[text] = usage
    }

    cross[name] = shades
  }

  return cross
}

export function buildApcaSameStep(palettes: Record<string, ApcaPaletteResult>): ApcaSameStepEntry[] {
  return namePairs(Object.keys(palettes)).flatMap(([a, b]) =>
    SHADE_KEYS.map((key): ApcaSameStepEntry => {
      const hexA = palettes[a]!.palette[key].hex
      const hexB = palettes[b]!.palette[key].hex
      const forward = apcaContrastHex(hexA, hexB)
      const reverse = apcaContrastHex(hexB, hexA)
      const lc = Math.abs(forward) >= Math.abs(reverse) ? forward : reverse
      return {
        key,
        palettes: [a, b],
        hexes: [hexA, hexB],
        lc,
        distinguishableByLightness: Math.abs(lc) >= LC_NON_TEXT,
      }
    })
  )
}

// ─── Compatibility JSON ──────────────────────────────────────────────────────

export type ApcaCombinedShadeCompat = {
  hex: string
  preferredText: string[]
  bodyText: string[]
  contentText: string[]
  largeText: string[]
  nonText: string[]
  crossPreferredText: string[]
  crossBodyText: string[]
  crossContentText: string[]
  crossLargeText: string[]
  crossNonText: string[]
  textSafe: boolean
}

export type ApcaCombinedCompat = Record<
  string,
  { source: string; shades: Record<ShadeKey, ApcaCombinedShadeCompat> }
>

const crossLabels = (pairs: ApcaCrossPair[]): string[] =>
  [...pairs].sort((a, b) => Math.abs(b.lc) - Math.abs(a.lc)).map((p) => `${p.palette}.${p.key}`)

// Compact form: each shade AS TEXT → background labels, by highest role. The
// `cross*` lists are shades of the other palettes, written "<palette>.<shade>".
export function buildApcaCombinedCompat(result: ApcaCombinedPaletteResult): ApcaCombinedCompat {
  const compat: ApcaCombinedCompat = {}

  for (const [name, single] of Object.entries(result.palettes)) {
    const own = buildApcaCompatMatrix(single)
    const shades = {} as Record<ShadeKey, ApcaCombinedShadeCompat>

    for (const shade of SHADE_KEYS) {
      const cross = result.cross[name]![shade]
      const crossTextCount = BUCKET_FIELDS.filter((f) => f !== 'nonText').reduce(
        (total, field) => total + cross[field].length,
        0
      )

      shades[shade] = {
        ...own[shade],
        crossPreferredText: crossLabels(cross.preferredText),
        crossBodyText: crossLabels(cross.bodyText),
        crossContentText: crossLabels(cross.contentText),
        crossLargeText: crossLabels(cross.largeText),
        crossNonText: crossLabels(cross.nonText),
        textSafe: own[shade].textSafe || crossTextCount > 0,
      }
    }

    compat[name] = { source: single.sourceColor, shades }
  }

  return compat
}

// ─── Validation ──────────────────────────────────────────────────────────────

export interface ApcaCombinedPairingResult {
  foreground: string
  background: string
  level: ApcaPairingLevel
  lc?: number
  foregroundHex?: string
  backgroundHex?: string
  message: string
}

export interface ApcaCombinedValidationReport {
  summary: string
  allPass: boolean
  pairings: ApcaCombinedPairingResult[]
}

// Directional: `foreground` is the TEXT, `background` the BACKGROUND.
export function validateCombinedApcaPairings(
  result: ApcaCombinedPaletteResult,
  pairings: Array<{ foreground: string; background: string }>
): ApcaCombinedValidationReport {
  const results: ApcaCombinedPairingResult[] = pairings.map(({ foreground, background }) => {
    const fg = resolveRef(foreground, result.palettes, result.theme, false)
    if (!fg.ok) return { foreground, background, level: 'invalid', message: fg.reason }

    const bg = resolveRef(background, result.palettes, result.theme, true)
    if (!bg.ok) return { foreground, background, level: 'invalid', message: bg.reason }

    const lc = apcaContrastHex(fg.hex, bg.hex)
    const level = classifyLc(lc)

    return {
      foreground,
      background,
      level,
      lc,
      foregroundHex: fg.hex,
      backgroundHex: bg.hex,
      message: `${foreground} as text on ${background}: Lc ${lc.toFixed(1)} — ${LEVEL_TEXT[level]}`,
    }
  })

  const allPass = results.every((r) => r.level !== 'invalid' && isTextLevel(r.level))

  return {
    summary: allPass
      ? '✓ All pairings pass APCA as text'
      : '✗ One or more pairings are not valid as text under APCA — fix before writing CSS',
    allPass,
    pairings: results,
  }
}
