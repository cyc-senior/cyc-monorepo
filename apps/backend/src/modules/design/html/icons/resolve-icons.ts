import { existsSync, readdirSync, readFileSync } from 'fs'
import { dirname, join } from 'path'

import { IconSet } from '../../../../generated/prisma/client'

/**
 * Icons of generated designs. The model writes `<i data-icon="name"></i>`;
 * the server draws the icon from the project's icon set as inline SVG (24×24
 * viewBox, `currentColor`). The `data-icon` attribute stays on the SVG, so a
 * design can be resolved again (a refinement, another icon set) or turned back
 * into placeholders for the model.
 */

interface IconShape {
  /** Presentation attributes of the root `<svg>`, e.g. `fill="none"`. */
  attrs: string
  /** Markup inside the `<svg>`, in a 24×24 coordinate system. */
  body: string
}

const STROKED =
  'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'
const FILLED = 'fill="currentColor"'

/** Icon names as the sets write them; also keeps names out of file paths. */
const NAME = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/

/** The directory holding a set's files, found through one file it contains. */
function dirOf(known: string): string {
  return dirname(require.resolve(known))
}

function svgFileSet(
  dir: () => string,
  attrs: string,
  wrap: (body: string) => string = (body) => body,
): (name: string) => IconShape | null {
  let root: string | null = null

  return (name) => {
    root ??= dir()
    const file = join(root, `${name}.svg`)
    if (!existsSync(file)) {
      return null
    }
    const svg = readFileSync(file, 'utf8')
    const inner = /<svg\b[^>]*>([\s\S]*)<\/svg>/i.exec(svg)?.[1]
    if (inner === undefined) {
      return null
    }
    const body = inner.replace(/\s*\n\s*/g, '').replace(/\s+\/>/g, '/>')

    return { attrs, body: wrap(body) }
  }
}

/** `@tabler/icons` does not export its SVG folder; find it from the package. */
function tablerDir(): string {
  for (const base of require.resolve.paths('@tabler/icons') ?? []) {
    const dir = join(base, '@tabler/icons/icons/outline')
    if (existsSync(dir)) {
      return dir
    }
  }
  throw new Error('@tabler/icons is not installed')
}

type HugeiconNode = [string, Record<string, string | number>]

let hugeiconFiles: Map<string, string> | null = null

/** `search-01` → the path of `Search01Icon.js`, whatever its casing. */
function hugeiconFile(name: string): string | null {
  if (!hugeiconFiles) {
    const dir = dirname(require.resolve('@hugeicons/core-free-icons'))
    hugeiconFiles = new Map(
      readdirSync(dir)
        .filter((file) => file.endsWith('Icon.js'))
        .map((file) => [file.slice(0, -7).toLowerCase(), join(dir, file)]),
    )
  }
  const key = name.replace(/[-_]/g, '')

  // Most free icons are numbered: `search` means `search-01`.
  return hugeiconFiles.get(key) ?? hugeiconFiles.get(`${key}01`) ?? null
}

const kebab = (key: string) =>
  key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)

function hugeicon(name: string): IconShape | null {
  const file = hugeiconFile(name)
  if (!file) {
    return null
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const loaded = require(file) as { default?: HugeiconNode[] } | HugeiconNode[]
  const nodes = Array.isArray(loaded) ? loaded : loaded.default
  if (!Array.isArray(nodes)) {
    return null
  }
  const body = nodes
    .map(([tag, attrs]) => {
      const serialized = Object.entries(attrs)
        .filter(([key]) => key !== 'key')
        .map(
          ([key, value]) =>
            `${kebab(key)}="${String(value).replace(/"/g, '&quot;')}"`,
        )
        .join(' ')

      return `<${tag} ${serialized}/>`
    })
    .join('')

  return { attrs: 'fill="none"', body }
}

const SETS: Record<IconSet, (name: string) => IconShape | null> = {
  LUCIDE: svgFileSet(() => dirOf('lucide-static/icons/house.svg'), STROKED),
  MATERIAL_SYMBOLS: svgFileSet(
    () => dirOf('@material-symbols/svg-400/outlined/home.svg'),
    FILLED,
    (body) => `<g transform="scale(0.025) translate(0 960)">${body}</g>`,
  ),
  HUGEICONS: hugeicon,
  HEROICONS: svgFileSet(
    () => dirOf('heroicons/24/outline/home.svg'),
    'fill="none" stroke="currentColor" stroke-width="1.5"',
  ),
  TABLER: svgFileSet(tablerDir, STROKED),
  PHOSPHOR: svgFileSet(
    () => dirOf('@phosphor-icons/core/assets/regular/house.svg'),
    FILLED,
    (body) => `<g transform="scale(0.09375)">${body}</g>`,
  ),
}

const cache = new Map<string, IconShape | null>()

function shapeOf(set: IconSet, name: string): IconShape | null {
  if (!NAME.test(name) || name.length > 100) {
    return null
  }
  const key = `${set}:${name}`
  let shape = cache.get(key)
  if (shape === undefined) {
    shape = SETS[set](name)
    // Only hits are kept: unknown names come from model output, unbounded.
    if (shape) {
      cache.set(key, shape)
    }
  }

  return shape
}

export function hasIcon(set: IconSet, name: string): boolean {
  return shapeOf(set, name) !== null
}

/**
 * One icon as a standalone `<svg>`, or null when the set has no such name.
 * `attrs` is added to the element as written.
 */
export function iconSvg(
  set: IconSet,
  name: string,
  attrs = 'aria-hidden="true"',
): string | null {
  const shape = shapeOf(set, name)

  return shape
    ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" ${shape.attrs} data-icon="${name}"${attrs ? ` ${attrs}` : ''}>${shape.body}</svg>`
    : null
}

const PLACEHOLDER = /<i\b([^<>]*\bdata-icon\s*=[^<>]*)>\s*<\/i\s*>/gi
const RESOLVED = /<svg\b([^<>]*\bdata-icon\s*=[^<>]*)>[\s\S]*?<\/svg\s*>/gi
const ATTRIBUTE =
  /([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
const SCRIPT_BLOCK = /(<script\b[^>]*>)([\s\S]*?)(<\/script\s*>)/gi
const RUNTIME =
  /<script\b[^>]*\bdata-icon-runtime\b[^>]*>[\s\S]*?<\/script\s*>\s*/gi

/** Attributes of a placeholder or resolved icon that survive resolving. */
const KEPT = /^(class|style|id|title|aria-label|data-.+)$/

function attributesOf(source: string): Map<string, string> {
  const attrs = new Map<string, string>()
  for (const [, name, double, single, bare] of source.matchAll(ATTRIBUTE)) {
    attrs.set(name.toLowerCase(), double ?? single ?? bare ?? '')
  }

  return attrs
}

function keptAttributes(attrs: Map<string, string>): string {
  const kept = [...attrs]
    .filter(([name]) => name !== 'data-icon' && KEPT.test(name))
    .map(([name, value]) => `${name}="${value.replace(/"/g, '&quot;')}"`)
  kept.push(attrs.get('aria-label') ? 'role="img"' : 'aria-hidden="true"')

  return kept.join(' ')
}

/** Applies `fn` to the parts of the document outside <script> bodies. */
function outsideScripts(html: string, fn: (part: string) => string): string {
  let out = ''
  let last = 0
  for (const match of html.matchAll(SCRIPT_BLOCK)) {
    out += fn(html.slice(last, match.index)) + match[0]
    last = match.index + match[0].length
  }

  return out + fn(html.slice(last))
}

function scriptBodies(html: string): string {
  return [...html.matchAll(SCRIPT_BLOCK)].map((match) => match[2]).join('\n')
}

const LITERAL_USE = /data-icon\s*=\s*\\?["']([^"'\\$`{}+]+)\\?["']/g

/**
 * Icon names a design's own scripts render. With a computed name
 * (`data-icon="${item.icon}"`) any string literal may be one.
 */
function scriptNames(scripts: string): {
  literal: Set<string>
  possible: Set<string>
} {
  const literal = new Set(
    [...scripts.matchAll(LITERAL_USE)].map((match) => match[1]),
  )
  const possible = new Set<string>()
  if (/data-icon\s*=\s*\\?["']?\s*(?:\$\{|["']\s*\+)/.test(scripts)) {
    for (const [, value] of scripts.matchAll(
      /["'`]([a-z0-9]+(?:[-_][a-z0-9]+)*)["'`]/g,
    )) {
      if (possible.size < 300) {
        possible.add(value)
      }
    }
  }

  return { literal, possible }
}

/** Draws icons a design's script inserts after the page has loaded. */
function runtimeScript(icons: Record<string, string>): string {
  const map = JSON.stringify(icons).replace(/</g, '\\u003c')

  return `<script data-icon-runtime>(() => {
  const icons = ${map};
  const draw = () => document.querySelectorAll('i[data-icon]').forEach((el) => {
    const svg = icons[el.getAttribute('data-icon')];
    if (!svg) return;
    const t = document.createElement('template');
    t.innerHTML = svg;
    const icon = t.content.firstElementChild;
    for (const a of el.attributes) if (a.name !== 'data-icon') icon.setAttribute(a.name, a.value);
    if (el.hasAttribute('aria-label')) { icon.removeAttribute('aria-hidden'); icon.setAttribute('role', 'img'); }
    el.replaceWith(icon);
  });
  new MutationObserver(draw).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-icon'] });
  draw();
})()</script>
`
}

/**
 * Replaces the document's `<i data-icon="name"></i>` placeholders (and icons
 * resolved earlier) with the set's SVGs. Placeholders with a name the set does
 * not have are left as they are; {@link unknownIcons} reports them. Icons the
 * design's scripts render are drawn by a small script added to the document.
 * Idempotent.
 */
export function resolveIcons(html: string, set: IconSet): string {
  const replace = (match: string, source: string) => {
    const attrs = attributesOf(source)

    return (
      iconSvg(set, attrs.get('data-icon') ?? '', keptAttributes(attrs)) ?? match
    )
  }
  let doc = outsideScripts(html.replace(RUNTIME, ''), (part) =>
    part.replace(RESOLVED, replace).replace(PLACEHOLDER, replace),
  )

  const { literal, possible } = scriptNames(scriptBodies(doc))
  const icons: Record<string, string> = {}
  for (const name of [...literal, ...possible]) {
    const svg = iconSvg(set, name)
    if (svg) {
      icons[name] = svg
    }
  }
  if (Object.keys(icons).length > 0) {
    const script = runtimeScript(icons)
    const end = doc.search(/<\/body\s*>/i)
    doc =
      end === -1
        ? doc + script
        : `${doc.slice(0, end)}${script}${doc.slice(end)}`
  }

  return doc
}

/** The names used as `data-icon` (markup and literal script uses) that the set does not have. */
export function unknownIcons(html: string, set: IconSet): string[] {
  const names = new Set<string>()
  const doc = html.replace(RUNTIME, '')
  outsideScripts(doc, (part) => {
    for (const match of part.matchAll(
      /<[a-z][^<>]*\bdata-icon\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
    )) {
      names.add(match[1] ?? match[2])
    }

    return part
  })
  for (const name of scriptNames(scriptBodies(doc)).literal) {
    names.add(name)
  }

  return [...names].filter((name) => !hasIcon(set, name))
}

/**
 * The document with resolved icons turned back into `<i data-icon>`
 * placeholders, for sending a design back to the model.
 */
export function unresolveIcons(html: string): string {
  return outsideScripts(html.replace(RUNTIME, ''), (part) =>
    part.replace(RESOLVED, (_match, source: string) => {
      const attrs = attributesOf(source)
      const kept = [...attrs]
        .filter(([name]) => KEPT.test(name))
        .map(([name, value]) => ` ${name}="${value.replace(/"/g, '&quot;')}"`)
        .join('')

      return `<i${kept}></i>`
    }),
  )
}
