/** Color math for the UI kits: WCAG contrast and mixing of #RRGGBB values. */

const BLACK = '#000000'
const WHITE = '#FFFFFF'

/** `value` upper-cased if it is a #RRGGBB color, else null. */
export function parseHex(value: string | null | undefined): string | null {
  return value && /^#[0-9a-f]{6}$/i.test(value) ? value.toUpperCase() : null
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255

    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })

  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort(
    (x, y) => y - x,
  )

  return (hi + 0.05) / (lo + 0.05)
}

/** `amount` (0–1) of `color` mixed into `base`, in sRGB. */
export function mix(color: string, base: string, amount: number): string {
  return `#${[1, 3, 5]
    .map((i) => {
      const c = parseInt(color.slice(i, i + 2), 16)
      const b = parseInt(base.slice(i, i + 2), 16)

      return Math.round(b + (c - b) * amount)
        .toString(16)
        .padStart(2, '0')
    })
    .join('')}`.toUpperCase()
}

/** White or near-black, whichever reads better on `hex` (WCAG contrast). */
export function onColor(hex: string): string {
  const luminance = relativeLuminance(hex)
  const onWhite = (1 + 0.05) / (luminance + 0.05)
  const onBlack = (luminance + 0.05) / (0.0039 + 0.05)

  return onWhite >= onBlack ? WHITE : '#0A0A0A'
}

/**
 * The color itself if it is readable as text on `background`, else the same
 * hue darkened (mixed with black) until it reaches `minContrast`.
 */
export function readableOn(
  hex: string,
  background: string,
  minContrast: number,
): string {
  for (let keep = 1; keep >= 0; keep -= 0.02) {
    const mixed = mix(hex, BLACK, Math.max(keep, 0))
    if (contrastRatio(mixed, background) >= minContrast) {
      return mixed
    }
  }

  return BLACK
}

/** {@link readableOn} a white background. */
export function readableOnWhite(hex: string, minContrast: number): string {
  return readableOn(hex, WHITE, minContrast)
}
