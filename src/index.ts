import { parseHex } from './math/color.js'
import { buildCompatibilityMatrix } from './algorithm/compatibility.js'
import { buildPalette } from './algorithm/palette.js'
import { buildApcaMatrix } from './algorithm/apca/compatibility.js'
import { buildApcaPalette } from './algorithm/apca/palette.js'
import { toCSSTokens as _toCSSTokens } from './output/tokens.js'
import { toApcaCSSTokens as _toApcaCSSTokens } from './output/apca-tokens.js'
import { buildPaletteUsage } from './output/usage.js'
import { buildApcaUsage } from './output/apca-usage.js'
import { validatePairings as _validatePairings, checkContrast as _checkContrast } from './output/validation.js'
import {
  validateApcaPairings as _validateApcaPairings,
  checkApcaContrast as _checkApcaContrast,
} from './output/apca-validation.js'
import {
  buildCrossUsage,
  buildSameStep,
  parseSeeds,
  validateCombinedPairings as _validateCombinedPairings,
} from './output/combined.js'
import {
  buildApcaCrossUsage,
  buildApcaSameStep,
  validateCombinedApcaPairings as _validateCombinedApcaPairings,
} from './output/apca-combined.js'
import type {
  ApcaCombinedPaletteResult,
  ApcaPaletteResult,
  CombinedPaletteResult,
  PaletteResult,
  PaletteSeeds,
  Theme,
} from './types.js'

// ─── WCAG 2.2 AA ─────────────────────────────────────────────────────────────

export function generatePalette(hex: string, theme: Theme): PaletteResult {
  const parsed = parseHex(hex)
  const palette = buildPalette(parsed, theme)
  const compatibility = buildCompatibilityMatrix(palette, theme)
  const usage = buildPaletteUsage(palette, compatibility, theme)
  return { palette, usage, theme, sourceColor: parsed }
}

export function toCSSTokens(result: PaletteResult, prefix?: string): string {
  return _toCSSTokens(result, prefix)
}

export const validatePairings = _validatePairings
export const checkContrast = _checkContrast

// ─── APCA (WCAG 3 draft) ─────────────────────────────────────────────────────

export function generateApcaPalette(hex: string, theme: Theme): ApcaPaletteResult {
  const parsed = parseHex(hex)
  const palette = buildApcaPalette(parsed, theme)
  const matrix = buildApcaMatrix(palette, theme)
  const usage = buildApcaUsage(palette, matrix, theme)
  return { model: 'apca', palette, usage, theme, sourceColor: parsed }
}

export function toApcaCSSTokens(result: ApcaPaletteResult, prefix?: string): string {
  return _toApcaCSSTokens(result, prefix)
}

export const validateApcaPairings = _validateApcaPairings
export const checkApcaContrast = _checkApcaContrast

// ─── Combined palettes ───────────────────────────────────────────────────────

// Generates one palette per named seed and measures every pair ACROSS them.
// Each palette is exactly what generatePalette returns for that seed; `cross`
// adds the pairs between palettes and `sameStep` reports how far apart two
// palettes are, in lightness, at each step.
export function combinePalettes(seeds: PaletteSeeds, theme: Theme): CombinedPaletteResult {
  const palettes = Object.fromEntries(
    parseSeeds(seeds).map(([name, hex]) => [name, generatePalette(hex, theme)])
  )
  return { theme, palettes, cross: buildCrossUsage(palettes), sameStep: buildSameStep(palettes) }
}

export function combineApcaPalettes(seeds: PaletteSeeds, theme: Theme): ApcaCombinedPaletteResult {
  const palettes = Object.fromEntries(
    parseSeeds(seeds).map(([name, hex]) => [name, generateApcaPalette(hex, theme)])
  )
  return {
    model: 'apca',
    theme,
    palettes,
    cross: buildApcaCrossUsage(palettes),
    sameStep: buildApcaSameStep(palettes),
  }
}

export const validateCombinedPairings = _validateCombinedPairings
export const validateCombinedApcaPairings = _validateCombinedApcaPairings

export type {
  PaletteResult,
  Palette,
  ShadeEntry,
  ContrastLevel,
  Theme,
  ShadeKey,
  MatrixKey,
  HexColor,
  CSSTokens,
  BackgroundKey,
  CompatiblePair,
  ShadeUsage,
  PaletteUsage,
  CompatibilityEntry,
  CompatibilityMatrix,
  ContrastModel,
  ApcaLevel,
  ApcaPolarity,
  ApcaMatrixEntry,
  ApcaMatrix,
  ApcaPair,
  ApcaShadeUsage,
  ApcaPaletteUsage,
  ApcaPaletteResult,
  PaletteSeeds,
  CrossPair,
  CrossShadeUsage,
  CrossUsage,
  SameStepEntry,
  CombinedPaletteResult,
  ApcaCrossPair,
  ApcaCrossShadeUsage,
  ApcaCrossUsage,
  ApcaSameStepEntry,
  ApcaCombinedPaletteResult,
} from './types.js'

export type { PairingLevel, PairingResult, ValidationReport, ContrastCheckResult } from './output/validation.js'
export type {
  ApcaPairingLevel,
  ApcaPairingResult,
  ApcaValidationReport,
  ApcaContrastCheckResult,
} from './output/apca-validation.js'
export type { CombinedPairingResult, CombinedValidationReport } from './output/combined.js'
export type { ApcaCombinedPairingResult, ApcaCombinedValidationReport } from './output/apca-combined.js'
