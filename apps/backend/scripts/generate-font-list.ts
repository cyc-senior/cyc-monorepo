/**
 * Replaces the Google Fonts families a design intent can choose from, in
 * `src/modules/design/html/fonts/google-fonts.json`, with every family of the
 * Google Fonts Developer API, most popular first.
 *
 * Needs a (free) API key in `GOOGLE_FONTS_API_KEY`. Without one, nothing is
 * changed: the committed file is a hand-picked list (including Thai-capable
 * families) that works as it is.
 *
 * Usage: `pnpm --filter backend run fonts:generate`
 */
import { writeFileSync } from 'fs'
import { resolve } from 'path'

type Category = 'sans' | 'serif' | 'display' | 'handwriting' | 'mono'

interface FontFamily {
  family: string
  category: Category
  weights: number[]
  subsets: string[]
}

const OUTPUT = resolve(
  __dirname,
  '../src/modules/design/html/fonts/google-fonts.json',
)

const CATEGORIES: Record<string, Category> = {
  'sans-serif': 'sans',
  serif: 'serif',
  display: 'display',
  handwriting: 'handwriting',
  monospace: 'mono',
}

async function fromApi(key: string): Promise<FontFamily[]> {
  const response = await fetch(
    `https://www.googleapis.com/webfonts/v1/webfonts?sort=popularity&key=${encodeURIComponent(key)}`,
  )
  if (!response.ok) {
    throw new Error(`Google Fonts Developer API: HTTP ${response.status}`)
  }
  const { items } = (await response.json()) as {
    items: Array<{
      family: string
      category: string
      variants: string[]
      subsets: string[]
    }>
  }

  return items
    .map((item) => ({
      family: item.family,
      category: CATEGORIES[item.category] ?? 'display',
      weights: item.variants
        .filter((v) => v === 'regular' || /^\d+$/.test(v))
        .map((v) => (v === 'regular' ? 400 : Number(v)))
        .sort((a, b) => a - b),
      subsets: item.subsets.filter((s) => s !== 'menu').sort(),
    }))
    .filter((font) => font.weights.length > 0)
}

async function main() {
  const key = process.env.GOOGLE_FONTS_API_KEY
  if (!key) {
    process.stdout.write(
      `GOOGLE_FONTS_API_KEY is not set, so the font list was not regenerated.\n` +
        `Kept the committed list unchanged: ${OUTPUT}\n` +
        `Set the variable to a Google Fonts Developer API key to fetch the full list.\n`,
    )
    return
  }
  const fonts = await fromApi(key)
  if (fonts.length === 0) {
    throw new Error('The API returned no families; kept the committed list.')
  }
  writeFileSync(
    OUTPUT,
    `[\n${fonts.map((font) => `  ${JSON.stringify(font)}`).join(',\n')}\n]\n`,
  )
  process.stdout.write(`Wrote ${fonts.length} families to ${OUTPUT}\n`)
}

void main().catch((error: unknown) => {
  process.stderr.write(`${String(error)}\n`)
  process.exit(1)
})
