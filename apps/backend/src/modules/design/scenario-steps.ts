import { StepKeyword } from '../../generated/prisma/client'

/** One Gherkin step of a scenario. */
export interface ScenarioStep {
  keyword: StepKeyword
  text: string
}

export const MAX_STEPS = 30
export const MAX_STEP_TEXT = 500

/**
 * Why the steps do not form a scenario, or null when they do. The frontend
 * checks the same rules before saving (`lib/scenario-steps.ts`).
 */
export function scenarioStepsError(steps: ScenarioStep[]): string | null {
  if (steps.length > MAX_STEPS) {
    return `A scenario can have at most ${MAX_STEPS} steps.`
  }
  for (const [index, step] of steps.entries()) {
    const text = step.text.trim()
    if (!text) {
      return `Step ${index + 1} needs text.`
    }
    if (text.length > MAX_STEP_TEXT) {
      return `Step ${index + 1} is longer than ${MAX_STEP_TEXT} characters.`
    }
  }
  if (steps[0]?.keyword === 'AND') {
    return 'The first step cannot start with And.'
  }
  const firstWhen = steps.findIndex((step) => step.keyword === 'WHEN')
  if (firstWhen === -1) {
    return 'Add at least one When step.'
  }
  const firstThen = steps.findIndex((step) => step.keyword === 'THEN')
  if (firstThen === -1) {
    return 'Add at least one Then step.'
  }
  if (firstThen < firstWhen) {
    return 'A Then step must come after a When step.'
  }

  return null
}

/** The stored `steps` JSON as typed steps (malformed entries dropped). */
export function parseSteps(value: unknown): ScenarioStep[] {
  if (!Array.isArray(value)) {
    return []
  }

  return value.filter(
    (item): item is ScenarioStep =>
      typeof item === 'object' &&
      item !== null &&
      ['GIVEN', 'WHEN', 'THEN', 'AND'].includes(
        (item as ScenarioStep).keyword,
      ) &&
      typeof (item as ScenarioStep).text === 'string',
  )
}
