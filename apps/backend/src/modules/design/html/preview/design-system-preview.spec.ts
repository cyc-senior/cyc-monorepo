import { IconSet } from '../../../../generated/prisma/client'
import { checkHtml } from '../check-html'
import { ICON_SETS } from '../icons/icon-sets'
import { buildDesignSystemPreview, PreviewInput } from './design-system-preview'

const input: PreviewInput = {
  project: {
    name: 'Room booker',
    clientOrProduct: 'KMUTT Library',
    platforms: ['DESKTOP'],
  },
  designSystem: 'SHADCN',
  colors: { primary: '#E8601C', secondary: '#1E2A5A', accent: null },
  extraColors: [],
  fonts: {},
  iconSet: 'LUCIDE',
  minContrast: 4.5,
}

describe('buildDesignSystemPreview', () => {
  it('names the project and the client', () => {
    const { html } = buildDesignSystemPreview(input)

    expect(html).toContain('<h1>Room booker</h1>')
    expect(html).toContain('Design system preview for KMUTT Library')
  })

  it('escapes what the designer typed', () => {
    const { html } = buildDesignSystemPreview({
      ...input,
      project: {
        ...input.project,
        name: '<script>alert(1)</script>',
        clientOrProduct: '"><img src=x onerror=alert(1)>',
      },
      extraColors: [{ name: '<b>Gold</b>', hex: '#C9A227', usage: 'Badges' }],
    })

    expect(html).not.toContain('<script')
    expect(html).not.toContain('<img')
    expect(html).not.toContain('<b>Gold</b>')
  })

  it.each(['SHADCN', 'MUI'] as const)(
    '%s: is built from the kit, with nothing the checks reject',
    (designSystem) => {
      const { html } = buildDesignSystemPreview({
        ...input,
        designSystem,
        project: { ...input.project, platforms: ['DESKTOP', 'MOBILE'] },
      })
      const { report } = checkHtml(html, {
        platforms: ['DESKTOP', 'MOBILE'],
        brandColors: [],
        designSystem,
        requireKit: true,
        iconSet: 'LUCIDE',
      })

      expect(report.issues.filter((i) => i.severity === 'error')).toEqual([])
      expect(report.removed).toEqual([])
    },
  )

  it.each(Object.keys(ICON_SETS) as IconSet[])(
    'draws every icon from %s',
    (iconSet) => {
      const { html } = buildDesignSystemPreview({ ...input, iconSet })

      expect(html).not.toMatch(/<i\b[^>]*data-icon/)
      expect(html.match(/<figure><svg/g)).toHaveLength(24)
    },
  )

  it('marks each tile, so the editor can scroll to it', () => {
    const { html } = buildDesignSystemPreview({
      ...input,
      project: { ...input.project, platforms: ['MOBILE'] },
    })

    expect(
      [...html.matchAll(/<section [^>]*data-tile="([^"]+)"/g)].map((m) => m[1]),
    ).toEqual([
      'colors',
      'type',
      'sign-in',
      'buttons',
      'settings',
      'notifications',
      'stats',
      'orders',
      'dialog',
      'icons',
      'mobile',
    ])
  })

  it('shows the mobile frame only for projects that target mobile', () => {
    expect(buildDesignSystemPreview(input).html).not.toContain('class="phone"')
    expect(
      buildDesignSystemPreview({
        ...input,
        project: { ...input.project, platforms: ['MOBILE'] },
      }).html,
    ).toContain('class="phone"')
  })

  it('uses the chosen fonts', () => {
    const { html } = buildDesignSystemPreview({
      ...input,
      fonts: { heading: 'Prompt', body: 'Sarabun' },
    })

    expect(html).toContain('family=Prompt:wght@400;500;600;700')
    expect(html).toContain('--font-body: "Sarabun"')
    expect(html).toContain('Headings: Prompt. Body: Sarabun.')
  })

  it('returns the color tokens, marking roles left to the design system', () => {
    const { tokens } = buildDesignSystemPreview({
      ...input,
      extraColors: [{ name: 'Gold', hex: '#C9A227', usage: 'Badges' }],
    })

    expect(tokens.find((t) => t.role === 'primary')).toMatchObject({
      hex: '#E8601C',
      isDefault: false,
    })
    expect(tokens.find((t) => t.role === 'accent')?.isDefault).toBe(true)
    expect(tokens.find((t) => t.role === 'extra')).toMatchObject({
      label: 'Gold',
      hex: '#C9A227',
    })
  })
})
