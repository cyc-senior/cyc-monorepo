import { kitOverrides } from './kit-overrides'
import { applyUiKit } from './ui-kits'

const BRAND = { primary: '#E8601C', secondary: '#1E2A5A', accent: '#F2B705' }

const page = (css: string, body = '') =>
  `<!DOCTYPE html><html><head><title>x</title><style>${css}</style></head><body>${body}</body></html>`

describe('kitOverrides', () => {
  it('reports MUI components the design restyles', () => {
    const html = applyUiKit(
      page(
        '.MuiListItemButton-root{border-radius:16px;border:1px solid #e1e1e1;margin:4px}',
      ),
      'MUI',
      BRAND,
    )

    expect(kitOverrides(html, 'MUI')).toEqual([
      {
        component: 'List item button',
        properties: ['border', 'border-radius'],
        match: 'MuiListItemButton-',
      },
    ])
  })

  it('reports shadcn slots, also inside @media', () => {
    const css =
      '@media (min-width:600px){[data-slot="card-header"]{padding:24px}}'

    expect(kitOverrides(page(css), 'SHADCN')).toEqual([
      {
        component: 'Card header',
        properties: ['padding'],
        match: 'data-slot="card-header"',
      },
    ])
  })

  it('ignores the kit itself, layout-only rules and elements inside kit components', () => {
    const html = applyUiKit(
      page(
        '.MuiCard-root{margin:8px;width:100%} .MuiCard-root h2{color:red} main{color:#111}',
      ),
      'MUI',
      BRAND,
    )

    expect(kitOverrides(html, 'MUI')).toEqual([])
  })
})
