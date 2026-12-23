/**
 * Gherkin scenario steps of a feature. The rules match the backend's
 * (`modules/design/scenario-steps.ts`), so problems show before saving.
 */

export type StepKeyword = "GIVEN" | "WHEN" | "THEN" | "AND";

export interface ScenarioStep {
  keyword: StepKeyword;
  text: string;
}

export const STEP_KEYWORDS: Array<{ value: StepKeyword; label: string }> = [
  { value: "GIVEN", label: "Given" },
  { value: "WHEN", label: "When" },
  { value: "THEN", label: "Then" },
  { value: "AND", label: "And" },
];

export const MAX_STEPS = 30;
export const MAX_STEP_TEXT = 500;
export const MAX_SCENARIO_NAME = 200;

export function keywordLabel(keyword: StepKeyword): string {
  return STEP_KEYWORDS.find((option) => option.value === keyword)?.label ?? keyword;
}

export interface StepProblems {
  /** Problems of single rows, by index. */
  rows: Record<number, string>;
  /** A problem with the order or set of keywords, once every row has text. */
  sequence: string | null;
}

export function checkSteps(steps: ScenarioStep[]): StepProblems {
  const rows: Record<number, string> = {};
  steps.forEach((step, index) => {
    const text = step.text.trim();
    if (!text) rows[index] = `Write step ${index + 1}, or remove it.`;
    else if (text.length > MAX_STEP_TEXT) {
      rows[index] = `Keep step ${index + 1} under ${MAX_STEP_TEXT} characters.`;
    }
  });
  if (steps[0]?.keyword === "AND") {
    rows[0] = "The first step can't start with And. Use Given or When.";
  }

  let sequence: string | null = null;
  const firstWhen = steps.findIndex((step) => step.keyword === "WHEN");
  const firstThen = steps.findIndex((step) => step.keyword === "THEN");
  if (steps.length > MAX_STEPS) sequence = `A scenario can have at most ${MAX_STEPS} steps.`;
  else if (firstWhen === -1) sequence = "Add at least one When step: what the user does.";
  else if (firstThen === -1) sequence = "Add at least one Then step: what the user should see.";
  else if (firstThen < firstWhen) sequence = "A Then step must come after a When step.";

  return { rows, sequence };
}

/** One scenario as Gherkin text. */
export function scenarioToGherkin(name: string, steps: ScenarioStep[]): string {
  return [
    `Scenario: ${name.trim() || "Untitled scenario"}`,
    ...steps.map((step) => `  ${keywordLabel(step.keyword)} ${step.text.trim()}`.trimEnd()),
  ].join("\n");
}

/**
 * The scenarios as text for a generation request, within `maxChars`: in full
 * when they fit, else only their names (the server has the steps anyway).
 */
export function scenariosForPrompt(
  scenarios: Array<{ name: string; steps: ScenarioStep[] }>,
  maxChars: number
): string {
  if (scenarios.length === 0) return "";
  const full = `\nAcceptance scenarios:\n${scenarios
    .map((scenario) => scenarioToGherkin(scenario.name, scenario.steps))
    .join("\n\n")}`;
  if (full.length <= maxChars) return full;
  const names = `\nAcceptance scenarios: ${scenarios.map((s) => s.name).join("; ")}.`;
  return names.length <= maxChars ? names : "";
}
