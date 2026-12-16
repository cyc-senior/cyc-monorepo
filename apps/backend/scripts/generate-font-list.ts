/**
 * Writes the Google Fonts families the design intent can choose from to
 * `src/modules/design/html/fonts/google-fonts.json` (committed).
 *
 * - With `GOOGLE_FONTS_API_KEY` set: every family of the Google Fonts
 *   Developer API, most popular first.
 * - Without a key: the hand-picked families below; their weights and subsets
 *   are probed from the public css2 endpoint (it answers 400 for a weight a
 *   family does not have).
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

const CURATED: Record<Category, string[]> = {
  sans: [
    'Inter',
    'Roboto',
    'Open Sans',
    'Lato',
    'Montserrat',
    'Poppins',
    'Nunito',
    'Nunito Sans',
    'Raleway',
    'Work Sans',
    'DM Sans',
    'Manrope',
    'Plus Jakarta Sans',
    'Outfit',
    'Source Sans 3',
    'Noto Sans',
    'Rubik',
    'Figtree',
    'Public Sans',
    'Geist',
    'IBM Plex Sans',
    'Karla',
    'Lexend',
    'Urbanist',
    'Space Grotesk',
    'Noto Sans Thai',
    'Noto Sans Thai Looped',
    'IBM Plex Sans Thai',
    'IBM Plex Sans Thai Looped',
    'Sarabun',
    'Prompt',
    'Kanit',
    'Mitr',
    'Anuphan',
    'Bai Jamjuree',
    'Chakra Petch',
    'K2D',
    'KoHo',
    'Krub',
    'Athiti',
    'Niramit',
    'Kodchasan',
    'Thasadith',
  ],
  serif: [
    'Merriweather',
    'Lora',
    'Playfair Display',
    'PT Serif',
    'Source Serif 4',
    'Libre Baskerville',
    'Crimson Text',
    'EB Garamond',
    'Noto Serif',
    'Fraunces',
    'Roboto Slab',
    'IBM Plex Serif',
    'Noto Serif Thai',
    'Pridi',
    'Trirong',
    'Taviraj',
    'Maitree',
  ],
  display: [
    'Bebas Neue',
    'Oswald',
    'Anton',
    'Abril Fatface',
    'Archivo Black',
    'DM Serif Display',
    'Righteous',
    'Chonburi',
    'Fahkwang',
    'Pattaya',
    'Srisakdi',
  ],
  handwriting: [
    'Caveat',
    'Dancing Script',
    'Pacifico',
    'Kalam',
    'Satisfy',
    'Itim',
    'Sriracha',
    'Charm',
    'Charmonman',
    'Mali',
  ],
  mono: [
    'JetBrains Mono',
    'Fira Code',
    'Source Code Pro',
    'IBM Plex Mono',
    'Roboto Mono',
    'Space Mono',
    'Geist Mono',
    'DM Mono',
  ],
}

// A modern browser UA: css2 then answers per subset, with `/* thai */` comments.
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'

async function css2(family: string, weight: number): Promise<string | null> {
  const url = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, '+')}:wght@${weight}`
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { headers: { 'User-Agent': UA } })
      if (response.status === 400) {
        return null
      }
      if (response.ok) {
        return await response.text()
      }
      throw new Error(`HTTP ${response.status}`)
    } catch (error) {
      if (attempt === 4) {
        throw new Error(`${url}: ${String(error)}`)
      }
      await new Promise((done) => setTimeout(done, 500 * attempt))
    }
  }
}

async function probe(family: string, category: Category): Promise<FontFamily> {
  const weights: number[] = []
  const subsets = new Set<string>()
  const results = await Promise.all(
    [100, 200, 300, 400, 500, 600, 700, 800, 900].map(
      async (weight) => [weight, await css2(family, weight)] as const,
    ),
  )
  for (const [weight, css] of results) {
    if (css) {
      weights.push(weight)
      for (const [, subset] of css.matchAll(
        /\/\*\s*([a-z][a-z0-9-]*)\s*\*\//g,
      )) {
        subsets.add(subset)
      }
    }
  }
  if (weights.length === 0) {
    throw new Error(`css2 knows no weight of "${family}"; check the name.`)
  }

  return { family, category, weights, subsets: [...subsets].sort() }
}

async function fromApi(key: string): Promise<FontFamily[]> {
  const response = await fetch(
    `https://www.googleapis.com/webfonts/v1/webfonts?sort=popularity&key=${key}`,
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
  const categories: Record<string, Category> = {
    'sans-serif': 'sans',
    serif: 'serif',
    display: 'display',
    handwriting: 'handwriting',
    monospace: 'mono',
  }

  return items
    .map((item) => ({
      family: item.family,
      category: categories[item.category] ?? 'display',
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
  let fonts: FontFamily[]
  if (key) {
    fonts = await fromApi(key)
  } else {
    fonts = []
    for (const [category, families] of Object.entries(CURATED)) {
      for (const family of families) {
        fonts.push(await probe(family, category as Category))
        process.stdout.write('.')
      }
    }
    process.stdout.write('\n')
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
