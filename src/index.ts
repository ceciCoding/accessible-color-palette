import { parseColor } from './input/parse.js'
import { buildCompatibilityMatrix } from './algorithm/compatibility.js'
import { buildPalette } from './algorithm/palette.js'
import { buildApcaMatrix } from './algorithm/apca/compatibility.js'
import { buildApcaPalette } from './algorithm/apca/palette.js'
import { toCSSTokens as _toCSSTokens, buildCompatMatrix as _buildCompatMatrix } from './output/tokens.js'
import type { ShadeCompat } from './output/tokens.js'
import { toApcaCSSTokens as _toApcaCSSTokens, buildApcaCompatMatrix as _buildApcaCompatMatrix } from './output/apca-tokens.js'
import type { ApcaShadeCompat } from './output/apca-tokens.js'
import { buildPaletteUsage } from './output/usage.js'
import { buildApcaUsage } from './output/apca-usage.js'
import { validatePairings as _validatePairings, describeContrast } from './output/validation.js'
import type { ContrastCheckResult } from './output/validation.js'
import { validateApcaPairings as _validateApcaPairings, describeApcaContrast } from './output/apca-validation.js'
import type { ApcaContrastCheckResult } from './output/apca-validation.js'
import type { ApcaPaletteResult, ColorInput, PaletteResult, ShadeKey, Theme } from './types.js'

// ─── WCAG 2.2 AA ─────────────────────────────────────────────────────────────

export function generatePalette(color: ColorInput, theme: Theme): PaletteResult {
  const parsed = parseColor(color)
  const palette = buildPalette(parsed, theme)
  const compatibility = buildCompatibilityMatrix(palette, theme)
  const usage = buildPaletteUsage(palette, compatibility, theme)
  return { palette, usage, theme, sourceColor: parsed }
}

export function toCSSTokens(result: PaletteResult, prefix?: string): string {
  return _toCSSTokens(result, prefix)
}

export const validatePairings = _validatePairings

export function buildCompatMatrix(result: PaletteResult): Record<ShadeKey, ShadeCompat> {
  return _buildCompatMatrix(result)
}

export function checkContrast(foreground: ColorInput, background: ColorInput): ContrastCheckResult {
  return describeContrast(parseColor(foreground), parseColor(background))
}

export { InvalidColorError } from './input/errors.js'
export type { InvalidColorFormat } from './input/errors.js'

// ─── APCA (WCAG 3 draft) ─────────────────────────────────────────────────────

export function generateApcaPalette(color: ColorInput, theme: Theme): ApcaPaletteResult {
  const parsed = parseColor(color)
  const palette = buildApcaPalette(parsed, theme)
  const matrix = buildApcaMatrix(palette, theme)
  const usage = buildApcaUsage(palette, matrix, theme)
  return { model: 'apca', palette, usage, theme, sourceColor: parsed }
}

export function toApcaCSSTokens(result: ApcaPaletteResult, prefix?: string): string {
  return _toApcaCSSTokens(result, prefix)
}

export const validateApcaPairings = _validateApcaPairings

export function buildApcaCompatMatrix(result: ApcaPaletteResult): Record<ShadeKey, ApcaShadeCompat> {
  return _buildApcaCompatMatrix(result)
}

// Directional: the first argument is the TEXT, the second the BACKGROUND.
export function checkApcaContrast(foreground: ColorInput, background: ColorInput): ApcaContrastCheckResult {
  return describeApcaContrast(parseColor(foreground), parseColor(background))
}

export type {
  PaletteResult,
  Palette,
  ShadeEntry,
  ContrastLevel,
  Theme,
  ShadeKey,
  MatrixKey,
  HexColor,
  ColorInput,
  RGBInput,
  HSLInput,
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
} from './types.js'

export type { ShadeCompat } from './output/tokens.js'
export type { ApcaShadeCompat } from './output/apca-tokens.js'

export type { PairingLevel, PairingResult, ValidationReport, ContrastCheckResult } from './output/validation.js'
export type {
  ApcaPairingLevel,
  ApcaPairingResult,
  ApcaValidationReport,
  ApcaContrastCheckResult,
} from './output/apca-validation.js'
