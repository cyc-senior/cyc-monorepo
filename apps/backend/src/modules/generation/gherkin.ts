/** What a feature looks like when it is written out for the model. */
export interface FeatureText {
  title: string
  description?: string | null
  problemStatement?: string | null
  acceptanceCriteria?: string | null
  scenarios?: Array<{
    name: string
    steps: Array<{ keyword: string; text: string }>
  }>
}

const KEYWORDS: Record<string, string> = {
  GIVEN: 'Given',
  WHEN: 'When',
  THEN: 'Then',
  AND: 'And',
}

/** One line: a line break in typed text must not start a new Gherkin line. */
const oneLine = (value: string) => value.replace(/\s+/g, ' ').trim()

const indented = (value: string | null | undefined) =>
  (value ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `  ${line}`)

/**
 * A feature and its acceptance scenarios in Gherkin:
 *
 * ```gherkin
 * Feature: Book a room
 *   As a student, I want to book a room
 *
 *   Scenario: A room is free
 *     Given room 2 is free
 *     When I book room 2
 *     Then I see a confirmation
 * ```
 */
export function renderFeature(feature: FeatureText): string {
  const lines = [
    `Feature: ${oneLine(feature.title)}`,
    ...indented(feature.description),
    ...(feature.problemStatement?.trim()
      ? [`  Problem: ${oneLine(feature.problemStatement)}`]
      : []),
    ...(feature.acceptanceCriteria?.trim()
      ? [`  Acceptance criteria: ${oneLine(feature.acceptanceCriteria)}`]
      : []),
  ]
  for (const scenario of feature.scenarios ?? []) {
    lines.push('', `  Scenario: ${oneLine(scenario.name)}`)
    for (const step of scenario.steps) {
      lines.push(
        `    ${KEYWORDS[step.keyword] ?? step.keyword} ${oneLine(step.text)}`,
      )
    }
  }

  return lines.join('\n')
}
