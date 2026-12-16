import { IconSet } from '../../../../generated/prisma/client'
import { checkHtml } from '../check-html'
import { sanitizeDesignHtml } from '../sanitize-html-design'
import { ICON_CONCEPTS, ICON_SETS } from './icon-sets'
import {
  hasIcon,
  iconSvg,
  resolveIcons,
  unknownIcons,
  unresolveIcons,
} from './resolve-icons'

const SETS = Object.keys(ICON_SETS) as IconSet[]

const page = (body: string) =>
  `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Icons</title></head><body><main><h1>Icons</h1>${body}</main></body></html>`

describe('icon sets', () => {
  it.each(SETS)('%s has every icon the preview and the prompt name', (set) => {
    const missing = ICON_CONCEPTS.map((c) => ICON_SETS[set].icons[c]).filter(
      (name) => !hasIcon(set, name),
    )

    expect(missing).toEqual([])
  })

  it.each(SETS)('%s draws in a 24×24 viewBox with currentColor', (set) => {
    const svg = iconSvg(set, ICON_SETS[set].icons.search)!

    expect(svg).toContain('viewBox="0 0 24 24"')
    expect(svg).toContain('currentColor')
    expect(svg).toMatch(/<(path|g|circle)\b/)
  })
})

describe('resolveIcons', () => {
  it('replaces a placeholder with the set’s SVG, keeping the name and attributes', () => {
    const html = resolveIcons(
      page('<i class="lead" data-icon="search"></i>'),
      'LUCIDE',
    )

    expect(html).not.toContain('<i ')
    expect(html).toMatch(
      /<svg xmlns="[^"]+" viewBox="0 0 24 24" fill="none" stroke="currentColor"[^>]* data-icon="search" class="lead" aria-hidden="true"><path/,
    )
  })

  it('gives a labelled icon role="img" instead of hiding it', () => {
    expect(
      resolveIcons('<i data-icon="bell" aria-label="Alerts"></i>', 'LUCIDE'),
    ).toMatch(/aria-label="Alerts" role="img"/)
  })

  it('is idempotent, and redraws in another set', () => {
    const once = resolveIcons(page('<i data-icon="search"></i>'), 'LUCIDE')

    expect(resolveIcons(once, 'LUCIDE')).toBe(once)
    expect(resolveIcons(once, 'TABLER')).not.toBe(once)
    expect(
      resolveIcons(once, 'TABLER').match(/data-icon="search"/g),
    ).toHaveLength(1)
  })

  it('finds Hugeicons by name with or without the -01 suffix', () => {
    expect(hasIcon('HUGEICONS', 'search-01')).toBe(true)
    expect(hasIcon('HUGEICONS', 'search')).toBe(true)
  })

  it('leaves unknown names in place and reports them', () => {
    const html = page(
      '<i data-icon="search"></i><i data-icon="definitely-not-an-icon"></i>',
    )

    expect(resolveIcons(html, 'LUCIDE')).toContain(
      '<i data-icon="definitely-not-an-icon"></i>',
    )
    expect(unknownIcons(html, 'LUCIDE')).toEqual(['definitely-not-an-icon'])
  })

  it('never reads outside the icon folder', () => {
    expect(hasIcon('LUCIDE', '../package')).toBe(false)
    expect(hasIcon('TABLER', '../filled/home')).toBe(false)
  })

  it('leaves script code alone and draws what it renders at runtime', () => {
    const script = `<script>list.innerHTML = '<i data-icon="trash-2"></i>'</script>`
    const html = resolveIcons(page(`<ul id="list"></ul>${script}`), 'LUCIDE')

    expect(html).toContain(script)
    expect(html).toContain('<script data-icon-runtime>')
    expect(html).toContain('"trash-2"')
    expect(resolveIcons(html, 'LUCIDE')).toBe(html)
  })

  it('includes string literals when a script computes the icon name', () => {
    const script =
      '<script>const items = [{ icon: "house" }, { icon: "user" }]; el.innerHTML = items.map(i => `<i data-icon="${i.icon}"></i>`).join("")</script>'
    const html = resolveIcons(page(script), 'LUCIDE')

    expect(html).toContain('"house"')
    expect(html).toContain('"user"')
  })

  it('reports an unknown name a script renders', () => {
    expect(
      unknownIcons(
        page(`<script>x.innerHTML = '<i data-icon="nope-nope"></i>'</script>`),
        'LUCIDE',
      ),
    ).toEqual(['nope-nope'])
  })

  it.each(SETS)('%s icons survive the sanitizer', (set) => {
    const name = ICON_SETS[set].icons.settings
    const clean = sanitizeDesignHtml(
      resolveIcons(page(`<i data-icon="${name}"></i>`), set),
    )

    expect(clean).toContain(`data-icon="${name}"`)
    expect(clean).toMatch(/<path\b[^>]*\bd="/)
  })
})

describe('unresolveIcons', () => {
  it('turns drawn icons back into placeholders', () => {
    const original = page('<i class="lead" data-icon="search"></i>')

    expect(unresolveIcons(resolveIcons(original, 'LUCIDE'))).toBe(
      page('<i data-icon="search" class="lead"></i>'),
    )
  })
})

describe('checkHtml with an icon set', () => {
  const check = (body: string, requireKit: boolean) =>
    checkHtml(resolveIcons(page(body), 'LUCIDE'), {
      platforms: ['DESKTOP'],
      brandColors: [],
      iconSet: 'LUCIDE',
      requireKit,
    }).report.issues.filter((issue) => /icon/i.test(issue.message))

  it('fails a generated design that names an icon the set does not have', () => {
    const issues = check('<i data-icon="unicorn-rocket"></i>', true)

    expect(issues).toHaveLength(1)
    expect(issues[0].severity).toBe('error')
    expect(issues[0].message).toContain('unicorn-rocket')
    expect(issues[0].message).toContain('Lucide')
  })

  it('only warns for a hand-made design', () => {
    expect(check('<i data-icon="unicorn-rocket"></i>', false)[0].severity).toBe(
      'warning',
    )
  })

  it('passes known names', () => {
    expect(check('<i data-icon="search"></i>', true)).toEqual([])
  })
})
