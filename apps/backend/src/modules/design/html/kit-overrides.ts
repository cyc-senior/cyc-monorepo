import { UiLibrary } from '../../../generated/prisma/client'
import { stripUiKit } from './ui-kits'

/** A kit component the design's own CSS restyles, and how. */
export interface KitOverride {
  /** Readable name, e.g. "List item button" or "Card header". */
  component: string
  /** Visual properties changed, e.g. ["border", "border-radius"]. */
  properties: string[]
  /**
   * Text in the markup of the restyled elements, to find them:
   * `MuiListItemButton-` (MUI class) or `data-slot="card"` (shadcn).
   */
  match: string
}

/**
 * Properties that change how a component looks (layout such as margin,
 * width or position is free: placing a component is not restyling it).
 */
const VISUAL =
  /^(border(-[a-z-]+)?|outline(-[a-z-]+)?|background(-[a-z-]+)?|color|box-shadow|padding(-[a-z-]+)?|font(-[a-z-]+)?|letter-spacing|text-transform|text-decoration(-[a-z-]+)?)$/

/** "ListItemButton" → "List item button"; "card-header" → "Card header". */
function readable(name: string): string {
  const words = name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/-/g, ' ')
    .toLowerCase()

  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** The kit component a selector styles: its last compound must name one. */
function componentOf(
  selector: string,
  system: UiLibrary,
): { name: string; match: string } | null {
  const subject =
    selector
      .trim()
      .split(/\s*[>+~]\s*|\s+/)
      .pop() ?? ''
  if (system === 'MUI') {
    const mui = /\.Mui([A-Z][A-Za-z]*)-[A-Za-z]+/.exec(subject)
    return mui ? { name: readable(mui[1]), match: `Mui${mui[1]}-` } : null
  }
  const slot = /\[data-slot\s*=\s*["']?([a-z-]+)["']?\]/.exec(subject)
  return slot
    ? { name: readable(slot[1]), match: `data-slot="${slot[1]}"` }
    : null
}

/**
 * Kit components the design's own stylesheets restyle (the kit's block is
 * ignored). Such a design no longer follows the selected UI kit: the
 * designer asked for it, so it is kept, but they are told. Inline `style`
 * attributes are not counted: the model uses them for layout and brand
 * colors all the time.
 */
export function kitOverrides(html: string, system: UiLibrary): KitOverride[] {
  const css = [
    ...stripUiKit(html).matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi),
  ]
    .map((m) => m[1])
    .join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, '')
  const found = new Map<string, { match: string; props: Set<string> }>()
  // Innermost rules only: inside @media the selector is still the rule's own.
  for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (selectors.trim().startsWith('@')) {
      continue
    }
    const properties = body
      .split(';')
      .map((decl) => decl.split(':')[0]?.trim().toLowerCase())
      .filter((prop): prop is string => Boolean(prop) && VISUAL.test(prop))
    if (properties.length === 0) {
      continue
    }
    for (const selector of selectors.split(',')) {
      const component = componentOf(selector, system)
      if (!component) {
        continue
      }
      const entry = found.get(component.name) ?? {
        match: component.match,
        props: new Set<string>(),
      }
      properties.forEach((prop) => entry.props.add(prop))
      found.set(component.name, entry)
    }
  }

  return [...found].map(([component, { match, props }]) => ({
    component,
    properties: [...props].sort(),
    match,
  }))
}
