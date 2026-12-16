import data from './google-fonts.json'

export interface FontFamily {
  family: string
  /** sans, serif, display, handwriting or mono */
  category: string
  /** The weights Google Fonts serves for the family. */
  weights: number[]
  subsets: string[]
}

/** The families a design intent can choose, from the committed list. */
export const FONT_FAMILIES: readonly FontFamily[] = data

export const FONT_FAMILY_NAMES: readonly string[] = FONT_FAMILIES.map(
  (font) => font.family,
)

const BY_NAME = new Map(FONT_FAMILIES.map((font) => [font.family, font]))

export function findFont(family: string | null | undefined): FontFamily | null {
  return family ? (BY_NAME.get(family) ?? null) : null
}
