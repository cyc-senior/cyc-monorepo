import { IconSet, Platform, UiLibrary } from '../../generated/prisma/client'
import { HtmlIssue } from '../design/html/check-html'
import { ICON_CONCEPTS, ICON_SETS } from '../design/html/icons/icon-sets'
import { unresolveIcons } from '../design/html/icons/resolve-icons'
import { KitFonts, stripUiKit, uiKitReference } from '../design/html/ui-kits'
import { defaultIconSet, ExtraColor } from '../design/html/ui-kits/brand'
import { renderFeature } from './gherkin'
import { LlmMessage } from './llm.client'

/** Version tag of the snapshot below; jobs with another shape are not run. */
export const GENERATION_INPUT_FORMAT = 'html-v1'

export interface PersonaInput {
  name: string
  age: number | null
  shortDescription: string
  behavioralConsiderations: string[]
  frustrations: string[]
  goals: string[]
  tasks: string[]
}

/**
 * Everything a job generates from, copied when the job is created (stored as
 * `inputSnapshot`): the project, its design intent, the user personas, the
 * user stories and the designer's prompt.
 */
export interface GenerationInput {
  format: typeof GENERATION_INPUT_FORMAT
  project: {
    name: string
    clientOrProduct: string
    description: string | null
    platforms: Platform[]
  }
  intent: {
    statement: string | null
    designSystem: UiLibrary
    designStandards: string[]
    designGuidelines: string | null
    colors: {
      primary: string | null
      secondary: string | null
      accent: string | null
      // Jobs queued before these roles existed have none of them.
      neutral?: string | null
      success?: string | null
      warning?: string | null
      error?: string | null
      info?: string | null
    }
    extraColors?: ExtraColor[]
    /** Google Fonts families; empty = the design system's font. */
    fonts?: KitFonts
    iconSet?: IconSet
    brandGuidelines: string | null
    toneOfVoice: string | null
    version: number
  }
  /** Personas defined by designers (and any AI personas the designer picked). */
  personas: PersonaInput[]
  stories: Array<{
    id: string
    title: string
    description: string | null
    acceptanceCriteria: string | null
    problemStatement: string | null
    scenarios?: Array<{
      name: string
      steps: Array<{ keyword: string; text: string }>
    }>
  }>
  /** The designer's prompt: what to design now. */
  prompt: string
  /** Synthesize and save a persona artifact from this prompt before designing. */
  synthesizePersona: boolean
  /** Set when the job refines an existing variant. */
  baseDesign?: { variantId: string; name: string; html: string } | null
  /**
   * Designer-reviewed feedback themes the round was opened to address (never
   * raw participant text).
   */
  feedbackThemes?: Array<{
    title: string
    summary: string
    category: string
    severity: string
    designerNote: string | null
  }>
}

const PLATFORM_LAYOUT: Record<Platform, string> = {
  DESKTOP: 'desktop (design at 1440px wide, content max-width ~1200px)',
  TABLET: 'tablet (768–1024px)',
  MOBILE: 'mobile (390px wide, touch targets ≥ 44px)',
}

/** The accessibility standard of the design intent (first listed), e.g. "WCAG 2.2 AA". */
export function accessibilityStandard(standards: string[] | undefined): string {
  return standards?.find((s) => /wcag/i.test(s)) ?? 'WCAG 2.1 AA'
}

/** Contrast minimums of a standard: AAA needs 7:1 (4.5:1 large), AA 4.5:1 (3:1). */
export function contrastMinimums(standard: string): {
  normal: number
  large: number
} {
  return /\bAAA\b/i.test(standard)
    ? { normal: 7, large: 4.5 }
    : { normal: 4.5, large: 3 }
}

function typographyRules(fonts: KitFonts): string {
  const name = (family: string | null | undefined) =>
    family ?? "the design system's font"

  return `Typography:
- Headings use var(--font-heading) (${name(fonts.heading)}) and all other text uses var(--font-body) (${name(fonts.body)}). Both are loaded and applied for you.
- Never import, link or name another font. If you set font-family at all, use only these two variables.`
}

function iconRules(iconSet: IconSet): string {
  const set = ICON_SETS[iconSet]

  return `Icons (${set.label}):
- Write every icon as an empty placeholder, <i data-icon="NAME"></i>. It is replaced with that icon's SVG, 1.25em in currentColor; size and color it through font-size and color. Never draw icons as inline SVG, emoji or icon fonts.
- NAME is one of the set's ${set.naming}. For example: ${ICON_CONCEPTS.map((concept) => set.icons[concept]).join(', ')}.
- Markup your script renders uses the same placeholder, with the name written literally where possible.
- An icon-only button or link needs an aria-label on the button or link.`
}

export function systemPrompt(
  designSystem: UiLibrary,
  standard = 'WCAG 2.1 AA',
  fonts: KitFonts = {},
  iconSet: IconSet = defaultIconSet(designSystem),
): string {
  const contrast = contrastMinimums(standard)

  return `You are a senior UX/UI designer and design engineer who designs in code. You produce high-fidelity, interactive prototypes that look and behave like real production applications, suitable for developer handoff and usability testing.

Output: only the JSON object required by the schema: "title" (prototype title), "rationale" (how the design serves the intent, personas and request; 2–5 sentences), and "html" (the complete interactive document).
When refining an existing design, "rationale" is the chat reply to the designer instead: one short sentence on what changed, then 2–3 lines starting with "- ", each one concrete change in under 15 words (e.g. "- Every attendee card: 16px radius, 1px light grey border"). No praise or design theory.

Design principles:
- Prioritize usability, visual hierarchy, consistency, discoverability, and efficient task completion.
- Design complete user journeys rather than isolated screens. Include connected views, dialogs, and interaction states as required by the request.
- Use realistic content and appropriate information density. Avoid generic layouts, excessive cards, unnecessary decoration, and lorem ipsum.
- Use meaningful microinteractions and transitions to communicate state changes.

HTML rules (rendered in a sandboxed iframe with JavaScript enabled):
- Complete HTML document with <!DOCTYPE html>, <html lang="...">, charset, viewport, descriptive title, ONE <style> and ONE <script> element.
- Use native HTML, CSS, and vanilla JavaScript. No frameworks, build tools, or backend dependencies.
- No external resources. Draw illustrations using inline SVG or CSS; icons follow the icon rules below.
- Responsive layouts and interactions for every target platform using CSS media queries.
- Use existing brand variables: var(--brand-primary), var(--brand-secondary), var(--brand-accent), their matching -foreground variables on colored backgrounds, and -text variables for accessible colored text. Never redefine them.

Interactivity:
- Implement connected views within a single HTML document, with functional navigation and consistent application state.
- Every enabled interactive control must work: buttons, menus, tabs, dialogs, forms, search, filters, sorting, and other relevant actions.
- Simulate backend operations using realistic in-memory data. Changes must propagate across related views and components.
- Include relevant loading, empty, error, success, validation, and confirmation states.
- Support complete primary user journeys, including cancellation, recovery, and return navigation.
- No dead buttons, placeholder actions, or browser alert(), confirm(), and prompt() dialogs.
- Use addEventListener instead of inline event handlers. No eval(), external network requests, storage dependencies, or access to the parent window. Keep all interactions inside the iframe.

Design system — use its components, do not imitate them:
${uiKitReference(designSystem)}
- Every button, input, select, textarea, checkbox, card, badge, alert, tab, and table must use the kit markup and available variants.
- Compose complex patterns from existing kit primitives rather than introducing competing component styles.
- CSS is only for layout, spacing, positioning, section backgrounds, responsive behavior, and interaction transitions. Never override the kit's component styling.

${typographyRules(fonts)}

${iconRules(iconSet)}

Accessibility (${standard}):
- Semantic landmarks and logical heading hierarchy, with exactly one h1 per active view.
- Visible form labels, descriptive accessible names, appropriate image alt text and SVG accessibility attributes.
- Text contrast at least ${contrast.normal}:1 (${contrast.large}:1 for large text). Use matching brand foreground variables.
- All interactions must support keyboard navigation and visible focus indicators.
- Manage modal focus, Escape dismissal, focus restoration, and dynamic ARIA states.
- Hidden views must not receive focus. Announce meaningful dynamic feedback and validation errors.
- Respect prefers-reduced-motion. Touch targets at least 24×24px (44×44px on mobile).

Before outputting, verify that the prototype is visually polished, responsive, accessible, design-system compliant, and that all primary user journeys work end to end.

Deliver a functional product experience, not a static mockup or disconnected collection of screens.`
}

/** The design prompt template: every part of the project context, in a fixed order. */
export function userPrompt(
  input: GenerationInput,
  personas: PersonaInput[],
  variant: {
    index: number
    total: number
    previous: Array<{ title: string; rationale: string }>
    /** Problems an earlier attempt at this design could not fix. */
    avoid?: string[]
  },
): string {
  const { project, intent } = input
  const section = (
    title: string,
    lines: Array<string | false | null | undefined>,
  ) => {
    const body = lines.filter(Boolean)

    return body.length > 0 ? [`## ${title}`, ...body, ''] : []
  }
  const color = (
    label: string,
    hex: string | null | undefined,
    usage: string,
  ) => hex && `- ${label}: ${hex}. Use for: ${usage}`
  const colors = [
    color(
      'Primary',
      intent.colors.primary,
      'main actions, links, focus rings and selected states',
    ),
    color(
      'Secondary',
      intent.colors.secondary,
      intent.designSystem === 'MUI'
        ? 'secondary actions (MuiButton-colorSecondary) and supporting brand areas'
        : 'secondary actions (data-variant="brand-secondary") and supporting brand areas',
    ),
    color(
      'Accent',
      intent.colors.accent,
      intent.designSystem === 'MUI'
        ? 'highlights and chips that draw attention (MuiChip-colorAccent); sparingly'
        : 'highlights and badges that draw attention (data-variant="accent"); sparingly',
    ),
    color(
      'Neutral',
      intent.colors.neutral,
      "text, borders and quiet surfaces; the kit's tokens are already tinted with it",
    ),
    color('Success', intent.colors.success, 'success messages and states'),
    color('Warning', intent.colors.warning, 'warnings and things to check'),
    color('Error', intent.colors.error, 'errors and destructive actions'),
    color('Info', intent.colors.info, 'informational messages'),
    ...(intent.extraColors ?? []).map((extra) =>
      color(extra.name, extra.hex, extra.usage),
    ),
  ]

  const lines = [
    ...section('Project', [
      `Name: ${project.name}`,
      `Client / product: ${project.clientOrProduct}`,
      project.description && `Description: ${project.description}`,
      `Target platforms: ${project.platforms.map((p) => PLATFORM_LAYOUT[p]).join('; ')}`,
    ]),
    ...section('Design intent', [
      intent.statement && `Goal: ${intent.statement}`,
      `Design system: ${intent.designSystem === 'MUI' ? 'Material Design / MUI' : 'shadcn/ui'}`,
      intent.designStandards.length > 0 &&
        `Standards to meet: ${intent.designStandards.join(', ')}`,
      intent.designGuidelines &&
        `Design guidelines: ${intent.designGuidelines}`,
    ]),
    ...section('Brand & corporate identity', [
      ...colors,
      intent.brandGuidelines && `Brand notes: ${intent.brandGuidelines}`,
    ]),
    ...section('Tone of voice (write all copy this way)', [intent.toneOfVoice]),
    ...section(
      'User personas (design for them)',
      personas.map((persona, i) =>
        describePersona(persona, i === 0 && input.synthesizePersona),
      ),
    ),
    ...section(
      'Feature and acceptance scenarios (Gherkin)',
      input.stories.length > 0
        ? [
            'The design must let a user complete every scenario below, end to end.',
            ...input.stories.map(renderFeature),
          ]
        : [],
    ),
    ...section(
      'Usability findings this iteration must address (reviewed by the designer)',
      (input.feedbackThemes ?? []).map(
        (theme) =>
          `- [${theme.severity} ${theme.category}] ${theme.title}: ${theme.summary}${theme.designerNote ? ` (designer note: ${theme.designerNote})` : ''}`,
      ),
    ),
    ...section(
      'Existing design to refine (keep everything the request does not change; if multiple numbered edits are listed, apply all of them; an element quoted in the request is an example of its component, so apply the change to every instance of that component in the design, e.g. every card of a list or grid, unless the request says only that one; return the full revised document)',
      [
        input.baseDesign &&
          [
            `"${input.baseDesign.name}":`,
            unresolveIcons(stripUiKit(input.baseDesign.html)),
          ].join('\n'),
      ],
    ),
    ...section('Designer request', [input.prompt]),
    ...section(
      'An earlier attempt at this design failed these checks: avoid them from the start',
      (variant.avoid ?? []).map((issue) => `- ${issue}`),
    ),
    ...section('Alternative', [
      `This is design alternative ${variant.index} of ${variant.total}.`,
      variant.previous.length > 0 &&
        [
          'Take a clearly different approach (layout, flow or emphasis) from the alternatives already made:',
          ...variant.previous.map((p) => `- ${p.title}: ${p.rationale}`),
        ].join('\n'),
    ]),
  ]

  return lines.join('\n').trim()
}

export function asConversation(
  input: GenerationInput,
  personas: PersonaInput[],
  variant: {
    index: number
    total: number
    previous: Array<{ title: string; rationale: string }>
    avoid?: string[]
  },
): LlmMessage[] {
  return [
    {
      role: 'system',
      content: systemPrompt(
        input.intent.designSystem,
        accessibilityStandard(input.intent.designStandards),
        input.intent.fonts,
        input.intent.iconSet,
      ),
    },
    { role: 'user', content: userPrompt(input, personas, variant) },
  ]
}

/** Asks for a corrected document, listing what failed. */
export function repairPrompt(issues: HtmlIssue[]): string {
  const listed = issues.slice(0, 25).map((issue) => {
    const what = issue.criterion ? `WCAG ${issue.criterion}` : issue.rule
    const where = issue.element ? ` ${issue.element}` : ''

    return `- ${what}${where}: ${issue.message}`
  })

  return [
    'The design above fails these checks. Return the same JSON object with the complete corrected HTML document, keeping everything else as it is:',
    ...listed,
    issues.length > 25
      ? `- …and ${issues.length - 25} more of the same kinds.`
      : '',
  ]
    .filter(Boolean)
    .join('\n')
}

function describePersona(persona: PersonaInput, fromPrompt: boolean): string {
  const list = (label: string, items: string[]) =>
    items.length > 0 ? `\n  ${label}: ${items.join('; ')}` : ''

  return `- ${persona.name}${persona.age ? `, ${persona.age}` : ''}${fromPrompt ? ' (primary persona for this request)' : ''}: ${persona.shortDescription}${list('Behavior', persona.behavioralConsiderations)}${list('Frustrations', persona.frustrations)}${list('Goals', persona.goals)}${list('Tasks', persona.tasks)}`
}

// ---------------------------------------------------------------------------
// Persona artifact
// ---------------------------------------------------------------------------

const PERSONA_SYSTEM = `You are a UX researcher. From a design request and the project context, synthesize ONE user persona: the person this request is really designing for. Ground it in the context; do not invent an unrelated audience. If existing personas already cover the request, sharpen the most relevant one for this request instead of inventing a different person, but still return a complete persona.

Return only the JSON object required by the schema: name (a realistic full name), age, shortDescription (1–3 sentences), behavioralConsiderations, frustrations, goals and tasks (2–6 short items each). Write in the language of the request.`

export function personaConversation(input: GenerationInput): LlmMessage[] {
  const { project, intent } = input
  const lines = [
    `Project: ${project.name} for ${project.clientOrProduct}${project.description ? ` — ${project.description}` : ''}`,
    `Platforms: ${project.platforms.join(', ')}`,
    intent.statement && `Design intent: ${intent.statement}`,
    intent.toneOfVoice && `Tone of voice: ${intent.toneOfVoice}`,
    input.personas.length > 0 &&
      `Existing personas:\n${input.personas.map((p) => `- ${p.name}${p.age ? ` (${p.age})` : ''}: ${p.shortDescription}`).join('\n')}`,
    input.stories.length > 0 &&
      `Features:\n${input.stories.map((s) => `- ${s.title}`).join('\n')}`,
    `Design request: ${input.prompt}`,
  ]

  return [
    { role: 'system', content: PERSONA_SYSTEM },
    { role: 'user', content: lines.filter(Boolean).join('\n') },
  ]
}
