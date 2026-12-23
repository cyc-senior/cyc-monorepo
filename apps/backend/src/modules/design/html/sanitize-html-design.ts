import sanitizeHtml from 'sanitize-html'

/** Largest design accepted (bytes of HTML). */
export const MAX_HTML_BYTES = 400_000

const FONT_STYLESHEET = /^https:\/\/fonts\.googleapis\.com\//i

/**
 * Tags a design may use. Inline <script> only (no src): the frontend runs it in
 * an opaque-origin sandbox under a no-network CSP. No iframe, object, embed,
 * base, form action or http-equiv meta.
 */
const TAGS = [
  'html',
  'head',
  'body',
  'title',
  'meta',
  'link',
  'style',
  'script',
  'header',
  'nav',
  'main',
  'section',
  'article',
  'aside',
  'footer',
  'div',
  'span',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'a',
  'strong',
  'em',
  'b',
  'i',
  'u',
  's',
  'small',
  'mark',
  'sub',
  'sup',
  'br',
  'hr',
  'blockquote',
  'q',
  'cite',
  'code',
  'pre',
  'kbd',
  'abbr',
  'time',
  'address',
  'figure',
  'figcaption',
  'picture',
  'img',
  'ul',
  'ol',
  'li',
  'dl',
  'dt',
  'dd',
  'table',
  'caption',
  'colgroup',
  'col',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'form',
  'fieldset',
  'legend',
  'label',
  'input',
  'button',
  'select',
  'option',
  'optgroup',
  'textarea',
  'output',
  'progress',
  'meter',
  'details',
  'summary',
  'dialog',
  'svg',
  'g',
  'path',
  'circle',
  'ellipse',
  'rect',
  'line',
  'polyline',
  'polygon',
  'text',
  'tspan',
  'defs',
  'stop',
  'desc',
  // Inside <svg> the parser keeps the author's casing; accept both.
  'linearGradient',
  'lineargradient',
  'radialGradient',
  'radialgradient',
  'clipPath',
  'clippath',
]

const GLOBAL_ATTRIBUTES = [
  'class',
  'id',
  'style',
  'role',
  'title',
  'lang',
  'dir',
  'tabindex',
  'hidden',
  'aria-*',
  'data-*',
]

// Attribute names arrive lower-cased; browsers restore SVG casing (viewBox, ...).
const SVG_ATTRIBUTES = [
  'viewbox',
  'xmlns',
  'fill',
  'fill-rule',
  'fill-opacity',
  'clip-rule',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-opacity',
  'stroke-dasharray',
  'stroke-miterlimit',
  'd',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'width',
  'height',
  'points',
  'transform',
  'opacity',
  'offset',
  'stop-color',
  'stop-opacity',
  'gradientunits',
  'gradienttransform',
  'preserveaspectratio',
  'focusable',
  'clip-path',
  'font-size',
  'font-weight',
  'text-anchor',
]

const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: TAGS,
  // <style> and inline <script> make a high-fidelity, interactive prototype.
  // CSS is cleaned below; scripts keep no src and run only in the frontend's
  // sandbox (scripts, never same-origin) behind a CSP with no network access.
  allowVulnerableTags: true,
  allowedAttributes: {
    '*': GLOBAL_ATTRIBUTES,
    html: ['lang', 'dir'],
    meta: ['charset', 'name', 'content'],
    link: ['rel', 'href', 'crossorigin'],
    // Never src: only the design's own inline code runs. Other types are data
    // blocks a script reads (JSON, templates) and must stay non-executable.
    script: [
      {
        name: 'type',
        multiple: false,
        values: [
          'module',
          'text/javascript',
          'application/json',
          'application/ld+json',
          'text/template',
        ],
      },
    ],
    a: ['href', 'name'],
    img: ['src', 'alt', 'width', 'height', 'loading', 'decoding'],
    input: [
      'type',
      'name',
      'value',
      'placeholder',
      'checked',
      'disabled',
      'required',
      'readonly',
      'min',
      'max',
      'step',
      'minlength',
      'maxlength',
      'pattern',
      'autocomplete',
      'inputmode',
      'size',
      'multiple',
    ],
    label: ['for'],
    button: ['type', 'disabled', 'name', 'value'],
    select: ['name', 'disabled', 'required', 'multiple', 'size'],
    option: ['value', 'selected', 'disabled', 'label'],
    optgroup: ['label', 'disabled'],
    textarea: [
      'name',
      'rows',
      'cols',
      'placeholder',
      'disabled',
      'required',
      'readonly',
      'maxlength',
    ],
    th: ['colspan', 'rowspan', 'scope', 'headers'],
    td: ['colspan', 'rowspan', 'headers'],
    col: ['span'],
    colgroup: ['span'],
    ol: ['start', 'reversed', 'type'],
    li: ['value'],
    time: ['datetime'],
    progress: ['value', 'max'],
    meter: ['value', 'min', 'max', 'low', 'high', 'optimum'],
    details: ['open'],
    dialog: ['open'],
    fieldset: ['disabled'],
    output: ['for'],
    svg: SVG_ATTRIBUTES,
    g: SVG_ATTRIBUTES,
    path: SVG_ATTRIBUTES,
    circle: SVG_ATTRIBUTES,
    ellipse: SVG_ATTRIBUTES,
    rect: SVG_ATTRIBUTES,
    line: SVG_ATTRIBUTES,
    polyline: SVG_ATTRIBUTES,
    polygon: SVG_ATTRIBUTES,
    text: SVG_ATTRIBUTES,
    tspan: SVG_ATTRIBUTES,
    linearGradient: SVG_ATTRIBUTES,
    lineargradient: SVG_ATTRIBUTES,
    radialGradient: SVG_ATTRIBUTES,
    radialgradient: SVG_ATTRIBUTES,
    stop: SVG_ATTRIBUTES,
    clipPath: SVG_ATTRIBUTES,
    clippath: SVG_ATTRIBUTES,
  },
  allowedSchemes: ['https', 'mailto', 'tel'],
  allowedSchemesByTag: { img: ['https', 'data'] },
  allowedSchemesAppliedToAttributes: ['href', 'src'],
  allowProtocolRelative: false,
  // Only Google Fonts stylesheets may be linked; everything else is dropped.
  exclusiveFilter: (frame) =>
    frame.tag === 'link' &&
    !(
      FONT_STYLESHEET.test(frame.attribs.href ?? '') &&
      (frame.attribs.rel ?? '').toLowerCase() === 'stylesheet'
    ),
}

const SCRIPT_BLOCK = /(<script\b[^>]*>)([\s\S]*?)(<\/script\s*>)/gi

/** Applies `fn` to everything but the bodies of <script> elements. */
function outsideScripts(html: string, fn: (part: string) => string): string {
  let out = ''
  let last = 0
  for (const match of html.matchAll(SCRIPT_BLOCK)) {
    const start = match.index
    out += fn(html.slice(last, start) + match[1]) + match[2] + match[3]
    last = start + match[0].length
  }
  return out + fn(html.slice(last))
}

/**
 * CSS hazards: imports, legacy script hooks and `url()`s to anything other
 * than https, data images/fonts and in-document references. Script bodies
 * are left alone: they are code, not CSS, and the CSP limits what they do.
 */
function cleanCss(html: string): string {
  return outsideScripts(html, cleanCssPart)
}

function cleanCssPart(html: string): string {
  return html
    .replace(/@import[^;]*;?/gi, '')
    .replace(/expression\s*\(/gi, 'blocked(')
    .replace(/(-moz-binding|behavior)\s*:/gi, 'blocked:')
    .replace(/javascript:/gi, 'blocked:')
    .replace(
      /url\(\s*(['"]?)\s*([^'")]*)\1\s*\)/gi,
      (match, _quote: string, target: string) =>
        /^(https:|data:(image|font)\/|#)/i.test(target.trim())
          ? match
          : 'url("")',
    )
}

/**
 * Turns LLM- or designer-written HTML into a self-contained document that is
 * safe to hand to the frontend: inline scripts only (no src), no event-handler
 * attributes, frames, external resources (except Google Fonts), http-equiv
 * meta or `javascript:` URLs. The frontend must render it in
 * `<iframe sandbox="allow-scripts allow-forms" srcdoc>` (never
 * `allow-same-origin`) with its CSP in front (`design-frame.ts`).
 */
export function sanitizeDesignHtml(raw: string): string {
  const cleaned = cleanCss(sanitizeHtml(quoteSelfClosing(raw), OPTIONS)).trim()

  return `<!DOCTYPE html>\n${cleaned}`
}

/**
 * Models sometimes leave the last attribute unquoted before a self-closing
 * slash (`<rect rx=2/>`); HTML parses that as `rx="2/"`, which breaks SVG
 * geometry. The value is quoted so the slash closes the tag instead.
 */
export function quoteSelfClosing(html: string): string {
  return html.replace(
    /(<[a-z][\w:-]*\b[^<>]*?\s[\w:-]+=)([^\s"'=<>`/]+)\/>/gi,
    '$1"$2"/>',
  )
}
