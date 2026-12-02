import { checkHtml } from './check-html'
import { sanitizeDesignHtml } from './sanitize-html-design'

const doc = (head: string, body = '<main><h1>Hi</h1></main>') =>
  `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>T</title>${head}</head><body>${body}</body></html>`

describe('sanitizeDesignHtml: interactive prototypes', () => {
  it('keeps an inline script body exactly as written', () => {
    const code =
      'const open = a < b && c > "d"; el.innerHTML = "<b>&amp;</b>"; const u = "url(javascript:x)"; /* @import x; */'
    const html = sanitizeDesignHtml(doc(`<script>${code}</script>`))
    expect(html).toContain(`<script>${code}</script>`)
  })

  it('drops script src, so only inline code runs', () => {
    const html = sanitizeDesignHtml(
      doc('<script src="https://evil.example/x.js"></script>'),
    )
    expect(html).not.toContain('evil.example')
    expect(html).toContain('<script></script>')
  })

  it('keeps data-block script types and drops unknown ones', () => {
    const html = sanitizeDesignHtml(
      doc(
        '<script type="application/json">{"a":1}</script><script type="text/x-evil">1</script>',
      ),
    )
    expect(html).toContain('<script type="application/json">{"a":1}</script>')
    expect(html).not.toContain('text/x-evil')
  })

  it('still strips event handlers, javascript: URLs, frames, base and http-equiv meta', () => {
    const html = sanitizeDesignHtml(
      doc(
        '<meta http-equiv="Content-Security-Policy" content="default-src *"><base href="https://evil.example/">',
        '<main><h1 onclick="x()">Hi</h1><a href="javascript:alert(1)">x</a><iframe src="https://evil.example"></iframe></main>',
      ),
    )
    expect(html).not.toMatch(/onclick|javascript:|<iframe|<base|http-equiv/i)
  })

  it('still cleans CSS outside scripts', () => {
    const html = sanitizeDesignHtml(
      doc(
        '<style>@import url(https://evil.example/a.css); .a { background: url(http://evil.example/x.png) }</style><script>const s = "url(http://x)";</script>',
      ),
    )
    expect(html).not.toContain('@import')
    expect(html).toContain('url("")')
    expect(html).toContain('const s = "url(http://x)";')
  })
})

describe('checkHtml: scripts', () => {
  it('reports an external script as removed, not inline ones', () => {
    const { report } = checkHtml(
      doc('<script>1</script><script src="https://x.example/a.js"></script>'),
      { platforms: [], brandColors: [] },
    )
    expect(report.removed).toEqual(['1 external <script src>(s)'])
  })
})
