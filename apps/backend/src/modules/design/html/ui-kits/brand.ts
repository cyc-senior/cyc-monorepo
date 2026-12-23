import { IconSet, UiLibrary } from '../../../../generated/prisma/client'

/** A brand color outside the standard roles. */
export interface ExtraColor {
  name: string
  hex: string
  usage: string
}

/** The icon set that goes with a design system when none is chosen. */
export function defaultIconSet(system: UiLibrary): IconSet {
  return system === 'MUI' ? 'MATERIAL_SYMBOLS' : 'LUCIDE'
}

/** The stored `extraColors` JSON as typed colors (malformed entries dropped). */
export function parseExtraColors(value: unknown): ExtraColor[] {
  if (!Array.isArray(value)) {
    return []
  }

  return value.filter(
    (item): item is ExtraColor =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as ExtraColor).name === 'string' &&
      typeof (item as ExtraColor).hex === 'string' &&
      /^#[0-9a-f]{6}$/i.test((item as ExtraColor).hex) &&
      typeof (item as ExtraColor).usage === 'string',
  )
}
