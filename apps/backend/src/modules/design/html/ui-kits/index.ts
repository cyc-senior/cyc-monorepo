import { IconSet, UiLibrary } from '../../../../generated/prisma/client'
import { findFont } from '../fonts/fonts'
import { resolveIcons } from '../icons/resolve-icons'
import { ExtraColor } from './brand'
import {
  contrastRatio,
  mix,
  onColor,
  parseHex,
  readableOn,
  readableOnWhite,
} from './colors'
import { MUI_CSS, MUI_FONT, MUI_REFERENCE } from './mui'
import { SHADCN_CSS, SHADCN_FONT, SHADCN_REFERENCE } from './shadcn'

export { onColor, readableOnWhite }

/**
 * The design intent's colors by role. Only `primary` is expected; an empty
 * role keeps the design system's default.
 */
export interface BrandColors {
  primary: string | null
  secondary: string | null
  accent: string | null
  neutral?: string | null
  success?: string | null
  warning?: string | null
  error?: string | null
  info?: string | null
}

type ColorRole = keyof Required<BrandColors>

/** Google Fonts families of the design intent; empty = the kit's font. */
export interface KitFonts {
  heading?: string | null
  body?: string | null
}

export interface KitOptions {
  fonts?: KitFonts
  /** When set, `<i data-icon>` placeholders are drawn from this icon set. */
  iconSet?: IconSet | null
}

interface UiKit {
  id: string
  font: { family: string; weights: number[] }
  /** Generic families after the chosen sans-serif font. */
  fallback: string
  css: string
  reference: string
  /** What an empty role looks like in this kit. */
  defaults: Record<ColorRole, string>
  tokens: (colors: BrandColors, minContrast: number) => string[]
}

const WHITE = '#FFFFFF'
const BLACK = '#000000'
const STATUS = ['success', 'warning', 'error', 'info'] as const

/** `--name`, its text color on top and its readable-on-white text color. */
function colorVars(
  name: string,
  hex: string,
  minContrast: number,
  foreground = 'foreground',
): string {
  return (
    `--${name}: ${hex}; --${name}-${foreground}: ${onColor(hex)}; ` +
    `--${name}-text: ${readableOnWhite(hex, minContrast)};`
  )
}

function shadcnTokens(colors: BrandColors, min: number): string[] {
  const primary = parseHex(colors.primary) ?? SHADCN.defaults.primary
  const tokens = [
    `--primary: ${primary}; --primary-foreground: ${onColor(primary)}; --ring: ${primary}; ` +
      `--primary-text: ${readableOnWhite(primary, min)};`,
  ]
  for (const role of STATUS) {
    const name = role === 'error' ? 'destructive' : role
    const hex = parseHex(colors[role])
    tokens.push(
      hex
        ? colorVars(name, hex, min)
        : `--${name}-text: ${readableOnWhite(SHADCN.defaults[role], min)};`,
    )
  }
  const neutral = parseHex(colors.neutral)
  if (neutral) {
    const background = mix(neutral, WHITE, 0.02)
    const muted = mix(neutral, WHITE, 0.07)
    const foreground = readableOn(mix(neutral, BLACK, 0.25), muted, 12)
    const border = mix(neutral, WHITE, 0.16)
    tokens.push(
      `--background: ${background}; --foreground: ${foreground}; --card-foreground: ${foreground}; --popover-foreground: ${foreground}; ` +
        `--muted: ${muted}; --muted-foreground: ${readableOn(neutral, muted, min)}; ` +
        `--secondary: ${muted}; --secondary-foreground: ${foreground}; --accent: ${muted}; --accent-foreground: ${foreground}; ` +
        `--border: ${border}; --input: ${border};`,
    )
  }

  return tokens
}

function muiTokens(colors: BrandColors, min: number): string[] {
  const role = (name: 'primary' | 'secondary') => {
    const hex = parseHex(colors[name]) ?? MUI.defaults[name]

    return colorVars(`mui-${name}`, hex, min, 'contrast')
  }
  const tokens = [role('primary'), role('secondary')]
  for (const status of STATUS) {
    const hex = parseHex(colors[status])
    if (hex) {
      const tint = mix(hex, WHITE, 0.1)
      tokens.push(
        `${colorVars(`mui-${status}`, hex, min, 'contrast')} ` +
          `--mui-${status}-tint: ${tint}; --mui-${status}-on-tint: ${readableOn(hex, tint, min)};`,
      )
    } else if (min > 4.5) {
      tokens.push(
        `--mui-${status}-text: ${readableOnWhite(MUI.defaults[status], min)};`,
      )
    }
  }
  const neutral = parseHex(colors.neutral)
  if (neutral) {
    const page = mix(neutral, WHITE, 0.03)
    tokens.push(
      `--mui-text-primary: ${readableOn(mix(neutral, BLACK, 0.25), page, 12)}; ` +
        `--mui-text-secondary: ${readableOn(neutral, page, min)}; ` +
        `--mui-text-disabled: ${mix(neutral, WHITE, 0.5)}; ` +
        `--mui-divider: ${mix(neutral, WHITE, 0.18)}; --mui-background-default: ${page};`,
    )
  }

  return tokens
}

const SHADCN: UiKit = {
  id: 'shadcn',
  font: SHADCN_FONT,
  fallback: 'ui-sans-serif, system-ui, sans-serif',
  css: SHADCN_CSS,
  reference: SHADCN_REFERENCE,
  defaults: {
    primary: '#171717',
    secondary: '#334155',
    accent: '#525252',
    neutral: '#737373',
    success: '#15803D',
    warning: '#B45309',
    error: '#E7000B',
    info: '#1D4ED8',
  },
  tokens: shadcnTokens,
}

const MUI: UiKit = {
  id: 'mui',
  font: MUI_FONT,
  fallback: '"Helvetica", "Arial", sans-serif',
  css: MUI_CSS,
  reference: MUI_REFERENCE,
  defaults: {
    primary: '#1976D2',
    secondary: '#9C27B0',
    accent: '#9C27B0',
    neutral: '#9E9E9E',
    success: '#2E7D32',
    warning: '#ED6C02',
    error: '#D32F2F',
    info: '#0288D1',
  },
  tokens: muiTokens,
}

const KITS: Record<UiLibrary, UiKit> = { SHADCN, MUI }

const ROLE_LABELS: Record<ColorRole, string> = {
  primary: 'Primary',
  secondary: 'Secondary',
  accent: 'Accent',
  neutral: 'Neutral',
  success: 'Success',
  warning: 'Warning',
  error: 'Error',
  info: 'Info',
}

/** One color as the designs will use it, with how readable text on it is. */
export interface ColorToken {
  /** A role (`primary`, `error`, …) or `extra` for another brand color. */
  role: ColorRole | 'extra'
  label: string
  hex: string
  /** The text color used on top of it. */
  foreground: string
  /** WCAG contrast ratio of `foreground` on `hex`. */
  contrast: number
  aa: boolean
  aaa: boolean
  /** The role was left empty: this is the design system's own color. */
  isDefault: boolean
}

function colorToken(
  role: ColorToken['role'],
  label: string,
  hex: string,
  isDefault: boolean,
): ColorToken {
  const foreground = onColor(hex)
  const contrast = Math.floor(contrastRatio(foreground, hex) * 100) / 100

  return {
    role,
    label,
    hex,
    foreground,
    contrast,
    aa: contrast >= 4.5,
    aaa: contrast >= 7,
    isDefault,
  }
}

/** Every color of a design intent as resolved for the design system. */
export function colorTokens(
  system: UiLibrary,
  colors: BrandColors,
  extras: ExtraColor[] = [],
): ColorToken[] {
  const { defaults } = KITS[system]

  return [
    ...(Object.keys(ROLE_LABELS) as ColorRole[]).map((role) => {
      const hex = parseHex(colors[role])

      return colorToken(role, ROLE_LABELS[role], hex ?? defaults[role], !hex)
    }),
    ...extras.flatMap((extra) => {
      const hex = parseHex(extra.hex)

      return hex ? [colorToken('extra', extra.name, hex, false)] : []
    }),
  ]
}

/** The families a kit block loads, and its `--font-*` variables. */
function kitFonts(kit: UiKit, fonts: KitFonts = {}) {
  const pick = (family: string | null | undefined) => {
    const font = findFont(family)
    if (!font) {
      return { ...kit.font, category: 'sans' }
    }
    // css2 answers 400 for a weight the family does not have.
    const weights = kit.font.weights.filter((w) => font.weights.includes(w))

    return {
      family: font.family,
      category: font.category,
      weights: weights.length > 0 ? weights : font.weights.slice(0, 1),
    }
  }
  const heading = pick(fonts.heading)
  const body = pick(fonts.body)
  const fallbacks: Record<string, string> = {
    serif: 'ui-serif, Georgia, serif',
    mono: 'ui-monospace, monospace',
    handwriting: 'cursive',
  }
  const stack = (font: { family: string; category: string }) =>
    `"${font.family}", ${fallbacks[font.category] ?? kit.fallback}`
  const families = new Map(
    [heading, body].map((font) => [font.family, font.weights]),
  )
  const query = [...families]
    .map(
      ([family, weights]) =>
        `family=${family.replace(/ /g, '+')}:wght@${weights.join(';')}`,
    )
    .join('&')

  return {
    href: `https://fonts.googleapis.com/css2?${query}&display=swap`,
    vars: `--font-heading: ${stack(heading)}; --font-body: ${stack(body)};`,
  }
}

/** The component reference the design prompt gives the model. */
export function uiKitReference(system: UiLibrary): string {
  return KITS[system].reference
}

/** Both kit blocks this module adds (font link and stylesheet). */
const KIT_BLOCKS =
  /<link\b[^>]*\bdata-ui-kit\b[^>]*>\s*|<style\b[^>]*\bdata-ui-kit\b[^>]*>[\s\S]*?<\/style>\s*/gi

/** The document without the kit (e.g. to send a design back to the model). */
export function stripUiKit(html: string): string {
  return html.replace(KIT_BLOCKS, '')
}

/**
 * Where the kit goes: before the design's first stylesheet in <head>, so the
 * kit is the base layer and a designer's requested restyle (CSS on a kit
 * class) wins. Generic CSS (`button {}`) still loses to the kit's class
 * selectors. Without a stylesheet in <head>, just before </head>; -1 when
 * the document has no </head>.
 */
function kitInsertAt(doc: string): number {
  const headEnd = doc.search(/<\/head>/i)
  if (headEnd === -1) {
    return -1
  }
  const firstSheet = doc
    .slice(0, headEnd)
    .search(/<style\b|<link\b[^>]*\brel\s*=\s*["']?stylesheet/i)

  return firstSheet === -1 ? headEnd : firstSheet
}

/**
 * Moves a saved design's kit block (font link and stylesheet, unchanged)
 * before the design's own CSS, for designs saved when the kit came last.
 * Returns the document unchanged when it has no kit or it is already there.
 */
export function moveUiKitFirst(html: string): string {
  const blocks = html.match(KIT_BLOCKS)
  if (!blocks) {
    return html
  }
  const doc = stripUiKit(html)
  const at = kitInsertAt(doc)
  if (at === -1) {
    return html
  }

  return `${doc.slice(0, at)}${blocks.join('')}${doc.slice(at)}`
}

/**
 * Adds the design system's stylesheet to a generated document, before the
 * design's own CSS (see {@link kitInsertAt}), with the design intent's colors
 * as the kit's tokens (`--primary` = brand primary, …),
 * `--brand-primary|secondary|accent` with readable `-foreground` and `-text`
 * colors for layout use, and `--font-heading` / `--font-body`. With an icon
 * set, `<i data-icon>` placeholders become that set's SVGs. Restyled kit
 * components are reported by `kitOverrides`. Idempotent: an existing kit
 * block is replaced.
 */
export function applyUiKit(
  html: string,
  system: UiLibrary,
  colors: BrandColors,
  /** Contrast normal text needs: 4.5 (AA) or 7 (AAA). */
  minContrast = 4.5,
  options: KitOptions = {},
): string {
  const kit = KITS[system]
  const fonts = kitFonts(kit, options.fonts)
  const accent = parseHex(colors.accent) ?? kit.defaults.accent
  const tint = mix(accent, WHITE, 0.15)
  const tokens = [
    fonts.vars,
    ...kit.tokens(colors, minContrast),
    ...(['primary', 'secondary', 'accent'] as const).map((role) =>
      colorVars(
        `brand-${role}`,
        parseHex(colors[role]) ?? kit.defaults[role],
        minContrast,
      ),
    ),
    `--brand-accent-tint: ${tint}; --brand-accent-on-tint: ${readableOn(accent, tint, minContrast)};`,
  ].join(' ')
  const block =
    `<link data-ui-kit="${kit.id}" rel="stylesheet" href="${fonts.href}">\n` +
    `<style data-ui-kit="${kit.id}">\n${kit.css}\n:root { ${tokens} }\n</style>\n`

  const stripped = stripUiKit(html)
  const doc = options.iconSet
    ? resolveIcons(stripped, options.iconSet)
    : stripped
  const at = kitInsertAt(doc)
  if (at !== -1) {
    return `${doc.slice(0, at)}${block}${doc.slice(at)}`
  }
  if (/<html\b[^>]*>/i.test(doc)) {
    return doc.replace(
      /<html\b[^>]*>/i,
      (open) => `${open}<head>${block}</head>`,
    )
  }

  return `<head>${block}</head>${doc}`
}

/** shadcn slots a model may write as a class name instead (`class="card"`). */
const SHADCN_CLASS_SLOTS = new Set([
  'card',
  'card-header',
  'card-title',
  'card-description',
  'card-action',
  'card-content',
  'card-footer',
  'badge',
  'alert',
  'alert-title',
  'alert-description',
  'avatar',
  'avatar-fallback',
  'separator',
  'skeleton',
  'tabs',
  'tabs-list',
  'tabs-trigger',
  'tabs-content',
  'table-container',
  'form-item',
  'form-description',
  'breadcrumb-list',
  'breadcrumb-item',
  'breadcrumb-link',
  'breadcrumb-page',
  'progress',
  'progress-indicator',
  'toggle-group',
  'toggle-group-item',
  'dialog-content',
  'dialog-header',
  'dialog-title',
  'dialog-description',
  'dialog-footer',
])

/** Slots that only make sense on one kind of element. */
const SHADCN_TAG_SLOTS: Record<string, { tags: string[]; slot: string }> = {
  btn: { tags: ['button', 'a'], slot: 'button' },
  button: { tags: ['button', 'a'], slot: 'button' },
  input: { tags: ['input'], slot: 'input' },
  textarea: { tags: ['textarea'], slot: 'textarea' },
  select: { tags: ['select'], slot: 'select' },
  label: { tags: ['label'], slot: 'label' },
  table: { tags: ['table'], slot: 'table' },
}

/**
 * Guardrail run before the kit is applied: the kit styles components by
 * `data-slot`, but models sometimes write the component name as a class
 * (`<div class="card">`, `<div class="card-header">`), which leaves it
 * unstyled (no padding, borders, …). Such elements get the matching
 * `data-slot`. Returns the document and how many elements were marked.
 */
export function normalizeKitMarkup(
  html: string,
  system: UiLibrary,
): { html: string; marked: number } {
  if (system !== 'SHADCN') {
    return { html, marked: 0 }
  }
  let marked = 0
  const out = html.replace(
    /<([a-z][a-z0-9]*)(\s[^<>]*?)?(\/?)>/gi,
    (tag, name: string, attrs: string | undefined, selfClose: string) => {
      if (!attrs || /\sdata-slot\s*=/i.test(attrs)) {
        return tag
      }
      const cls = attrs.match(/\sclass\s*=\s*(?:"([^"]*)"|'([^']*)')/i)
      if (!cls) {
        return tag
      }
      const tagName = name.toLowerCase()
      let slot: string | undefined
      for (const token of (cls[1] ?? cls[2]).split(/\s+/)) {
        const t = token.toLowerCase()
        const bound = SHADCN_TAG_SLOTS[t]
        if (SHADCN_CLASS_SLOTS.has(t)) {
          slot = t
        } else if (bound?.tags.includes(tagName)) {
          slot = bound.slot
        }
        if (slot) {
          break
        }
      }
      if (!slot) {
        return tag
      }
      marked++

      return `<${name}${attrs} data-slot="${slot}"${selfClose}>`
    },
  )

  return { html: out, marked }
}
