import { GenerationInput, systemPrompt, userPrompt } from './design-prompts'
import { renderFeature } from './gherkin'

const feature = {
  title: 'Book a room',
  description: 'As a student, I want to book a room\nScreens: room list',
  problemStatement: 'Students walk to the library to find it full.',
  acceptanceCriteria: null,
  scenarios: [
    {
      name: 'A room is free',
      steps: [
        { keyword: 'GIVEN', text: 'room 2 is free' },
        { keyword: 'AND', text: 'I am signed in' },
        { keyword: 'WHEN', text: 'I book room 2' },
        { keyword: 'THEN', text: 'I see a confirmation' },
      ],
    },
    {
      name: 'The room was just taken',
      steps: [
        { keyword: 'WHEN', text: 'I book room 2' },
        { keyword: 'THEN', text: 'I see other free rooms' },
      ],
    },
  ],
}

describe('renderFeature', () => {
  it('writes the feature and its scenarios in Gherkin', () => {
    expect(renderFeature(feature)).toBe(`Feature: Book a room
  As a student, I want to book a room
  Screens: room list
  Problem: Students walk to the library to find it full.

  Scenario: A room is free
    Given room 2 is free
    And I am signed in
    When I book room 2
    Then I see a confirmation

  Scenario: The room was just taken
    When I book room 2
    Then I see other free rooms`)
  })

  it('writes a feature without scenarios, as older stories are', () => {
    expect(
      renderFeature({
        title: 'Pay',
        acceptanceCriteria: 'A receipt\nis shown',
      }),
    ).toBe('Feature: Pay\n  Acceptance criteria: A receipt is shown')
  })

  it('keeps a line break in a step from starting another step', () => {
    expect(
      renderFeature({
        title: 'Pay',
        scenarios: [
          {
            name: 'x',
            steps: [{ keyword: 'WHEN', text: 'I pay\nThen it is free' }],
          },
        ],
      }),
    ).toContain('    When I pay Then it is free')
  })
})

describe('design prompts', () => {
  const input: GenerationInput = {
    format: 'html-v1',
    project: {
      name: 'Rooms',
      clientOrProduct: 'Library',
      description: null,
      platforms: ['DESKTOP'],
    },
    intent: {
      statement: null,
      designSystem: 'SHADCN',
      designStandards: ['WCAG 2.2 AA'],
      designGuidelines: null,
      colors: {
        primary: '#E8601C',
        secondary: null,
        accent: '#F2B705',
        error: '#8B0000',
      },
      extraColors: [
        { name: 'Gold tier', hex: '#C9A227', usage: 'Badges of gold members' },
      ],
      fonts: { heading: 'Prompt', body: 'Sarabun' },
      iconSet: 'TABLER',
      brandGuidelines: null,
      toneOfVoice: null,
      version: 1,
    },
    personas: [],
    stories: [{ id: 's-1', ...feature }],
    prompt: 'Design the booking page',
    synthesizePersona: false,
  }
  const prompt = userPrompt(input, [], { index: 1, total: 2, previous: [] })

  it('gives the scenarios as Gherkin', () => {
    expect(prompt).toContain('## Feature and acceptance scenarios (Gherkin)')
    expect(prompt).toContain('  Scenario: A room is free\n    Given room 2')
  })

  it('lists each set color with what it is for, and no empty role', () => {
    expect(prompt).toContain('- Primary: #E8601C. Use for: main actions')
    expect(prompt).toContain('- Accent: #F2B705. Use for: highlights')
    expect(prompt).toContain('- Error: #8B0000. Use for: errors')
    expect(prompt).toContain(
      '- Gold tier: #C9A227. Use for: Badges of gold members',
    )
    expect(prompt).not.toContain('Secondary:')
    expect(prompt).not.toContain('Neutral:')
  })

  it('tells the model the fonts and how to write icons of the set', () => {
    const system = systemPrompt(
      'SHADCN',
      'WCAG 2.2 AA',
      input.intent.fonts,
      input.intent.iconSet,
    )

    expect(system).toContain('var(--font-heading) (Prompt)')
    expect(system).toContain('var(--font-body) (Sarabun)')
    expect(system).toContain('Icons (Tabler)')
    expect(system).toContain('<i data-icon="NAME"></i>')
    expect(system).toContain('info-circle')
  })

  it('sends a design to refine with its icons as placeholders', () => {
    const refined = userPrompt(
      {
        ...input,
        baseDesign: {
          variantId: 'v-1',
          name: 'A',
          html: '<main><svg viewBox="0 0 24 24" data-icon="search" aria-hidden="true"><path d="M1 1h2"/></svg></main>',
        },
      },
      [],
      { index: 1, total: 1, previous: [] },
    )

    expect(refined).toContain('<main><i data-icon="search"></i></main>')
    expect(refined).not.toContain('M1 1h2')
  })
})
