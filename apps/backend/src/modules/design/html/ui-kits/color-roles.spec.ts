import { applyUiKit, BrandColors, colorTokens } from '.'
import { contrastRatio } from './colors'

const EMPTY: BrandColors = {
  primary: '#1A73E8',
  secondary: null,
  accent: null,
}

const page =
  '<!DOCTYPE html><html lang="en"><head><title>x</title></head><body></body></html>'

/** The value a kit block gives a custom property last (tokens come last). */
function token(html: string, name: string): string | null {
  const values = [...html.matchAll(new RegExp(`${name}: ([^;}]+)`, 'g'))]

  return values.at(-1)?.[1].trim() ?? null
}

describe('color roles', () => {
  it('maps status colors onto shadcn tokens', () => {
    const html = applyUiKit(page, 'SHADCN', {
      ...EMPTY,
      error: '#8b0000',
      success: '#006400',
      warning: '#FFD700',
      info: '#00008B',
    })

    expect(token(html, '--destructive')).toBe('#8B0000')
    expect(token(html, '--destructive-foreground')).toBe('#FFFFFF')
    expect(token(html, '--success')).toBe('#006400')
    expect(token(html, '--warning')).toBe('#FFD700')
    expect(token(html, '--warning-foreground')).toBe('#0A0A0A')
    expect(token(html, '--info')).toBe('#00008B')
  })

  it('maps status colors onto MUI tokens', () => {
    const html = applyUiKit(page, 'MUI', { ...EMPTY, success: '#006400' })

    expect(token(html, '--mui-success')).toBe('#006400')
    expect(token(html, '--mui-success-contrast')).toBe('#FFFFFF')
    expect(token(html, '--mui-success-tint')).toMatch(/^#[0-9A-F]{6}$/)
  })

  it('keeps the kit’s own color for an empty role', () => {
    const shadcn = applyUiKit(page, 'SHADCN', EMPTY)
    const mui = applyUiKit(page, 'MUI', EMPTY)

    expect(token(shadcn, '--destructive')).toBe('#e7000b')
    expect(token(shadcn, '--background')).toBe('#ffffff')
    expect(token(mui, '--mui-secondary')).toBe('#9C27B0')
    expect(token(mui, '--mui-text-primary')).toBe('rgba(0,0,0,0.87)')
    expect(mui).not.toContain('--mui-success-tint:')
  })

  it('exposes secondary as a filled button and accent as a badge tint', () => {
    const shadcn = applyUiKit(page, 'SHADCN', {
      ...EMPTY,
      secondary: '#1E2A5A',
      accent: '#F2B705',
    })
    const mui = applyUiKit(page, 'MUI', { ...EMPTY, accent: '#F2B705' })

    expect(token(shadcn, '--brand-secondary')).toBe('#1E2A5A')
    expect(shadcn).toContain('[data-variant="brand-secondary"]')
    expect(token(shadcn, '--brand-accent')).toBe('#F2B705')
    expect(shadcn).toContain('[data-variant="accent"]')
    expect(mui).toContain('.MuiChip-colorAccent')
  })

  it.each([
    ['SHADCN', '--foreground', '--background'],
    ['SHADCN', '--muted-foreground', '--muted'],
    ['MUI', '--mui-text-primary', '--mui-background-default'],
    ['MUI', '--mui-text-secondary', '--mui-background-default'],
  ] as const)(
    '%s: a neutral color yields %s readable on %s',
    (system, text, surface) => {
      for (const neutral of ['#64748B', '#C9A227', '#FF00AA', '#EEEEEE']) {
        const html = applyUiKit(page, system, { ...EMPTY, neutral })

        expect(
          contrastRatio(token(html, text)!, token(html, surface)!),
        ).toBeGreaterThanOrEqual(4.5)
      }
    },
  )

  it('makes status text readable at the contrast the standard needs', () => {
    for (const min of [4.5, 7]) {
      const html = applyUiKit(
        page,
        'SHADCN',
        { ...EMPTY, warning: '#FFD700' },
        min,
      )

      expect(
        contrastRatio(token(html, '--warning-text')!, '#FFFFFF'),
      ).toBeGreaterThanOrEqual(min)
      expect(
        contrastRatio(token(html, '--destructive-text')!, '#FFFFFF'),
      ).toBeGreaterThanOrEqual(min)
    }
  })

  it('tints accent text so it reads on its own badge', () => {
    const html = applyUiKit(page, 'SHADCN', { ...EMPTY, accent: '#F2B705' })

    expect(
      contrastRatio(
        token(html, '--brand-accent-on-tint')!,
        token(html, '--brand-accent-tint')!,
      ),
    ).toBeGreaterThanOrEqual(4.5)
  })
})

describe('fonts', () => {
  const href = (html: string) =>
    /href="(https:\/\/fonts\.googleapis\.com[^"]+)"/.exec(html)![1]

  it('uses the kit’s own font when none is chosen', () => {
    expect(href(applyUiKit(page, 'SHADCN', EMPTY))).toBe(
      'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap',
    )
    expect(href(applyUiKit(page, 'MUI', EMPTY))).toBe(
      'https://fonts.googleapis.com/css2?family=Roboto:wght@300;400;500;700&display=swap',
    )
  })

  it('requests only the weights each chosen family has', () => {
    const html = applyUiKit(page, 'SHADCN', EMPTY, 4.5, {
      fonts: { heading: 'Lato', body: 'Bebas Neue' },
    })

    expect(href(html)).toBe(
      'https://fonts.googleapis.com/css2?family=Lato:wght@400;700&family=Bebas+Neue:wght@400&display=swap',
    )
  })

  it('loads a family once when heading and body share it', () => {
    const html = applyUiKit(page, 'SHADCN', EMPTY, 4.5, {
      fonts: { heading: 'Sarabun', body: 'Sarabun' },
    })

    expect(href(html).match(/family=/g)).toHaveLength(1)
  })

  it('declares heading and body variables with a fallback of the family’s kind', () => {
    const html = applyUiKit(page, 'SHADCN', EMPTY, 4.5, {
      fonts: { heading: 'Lora', body: 'Prompt' },
    })

    expect(html).toContain('--font-heading: "Lora", ui-serif, Georgia, serif;')
    expect(html).toContain(
      '--font-body: "Prompt", ui-sans-serif, system-ui, sans-serif;',
    )
    expect(html).toContain('font-family: var(--font-body)')
  })

  it('ignores a family that is not in the list', () => {
    const html = applyUiKit(page, 'SHADCN', EMPTY, 4.5, {
      fonts: { body: '"; } body { display:none } "' },
    })

    expect(html).not.toContain('display:none }')
  })
})

describe('colorTokens', () => {
  it('reports the text color on each color and how readable it is', () => {
    const tokens = colorTokens('SHADCN', {
      primary: '#000000',
      secondary: '#FFFFFF',
      accent: '#777777',
    })

    expect(tokens.find((t) => t.role === 'primary')).toMatchObject({
      foreground: '#FFFFFF',
      contrast: 21,
      aa: true,
      aaa: true,
    })
    expect(tokens.find((t) => t.role === 'secondary')?.foreground).toBe(
      '#0A0A0A',
    )
    expect(tokens.find((t) => t.role === 'accent')?.aaa).toBe(false)
  })

  it('lists every role, with the kit default for empty ones', () => {
    expect(colorTokens('MUI', EMPTY).map((t) => t.role)).toEqual([
      'primary',
      'secondary',
      'accent',
      'neutral',
      'success',
      'warning',
      'error',
      'info',
    ])
  })
})
