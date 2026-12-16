import type { UserStoryItem } from "@/lib/project-client";

/** One feature (a user story in the API) is one design cycle: these are its steps. */
export type CycleStepKey = "feature" | "scenarios" | "prompt" | "refine" | "test";
export type CycleStepState = "done" | "current" | "todo";

export interface CycleStep {
  key: CycleStepKey;
  label: string;
  state: CycleStepState;
  /** Where the step is worked on; none while it can't be opened yet. */
  href?: string;
}

/**
 * Where a story's designs are: the Generating page only while its *first*
 * A/B generation runs (or failed before producing designs); afterwards always
 * the Refine page, where refinements show their own progress.
 */
export function designHref(projectId: string, story: UserStoryItem): string | undefined {
  const cycle = story.designCycle;
  if (!cycle) return undefined;
  const round = `/projects/${projectId}/rounds/${cycle.roundId}`;
  if (cycle.variantCount > 0) return `${round}/refine`;
  // A cancelled generation with no design goes back to the prompt.
  if (cycle.activeJob?.status === "CANCELLED" || cycle.roundStatus === "CANCELLED") {
    return undefined;
  }
  // The build is followed in the round's chat.
  return `${round}/refine`;
}

/**
 * The design step's name: "Generate design" until the story's first A/B
 * designs exist, then "Refine UI" (sidebar and breadcrumb).
 */
export function designStepLabel(story: Pick<UserStoryItem, "designCycle">): "Generate design" | "Refine UI" {
  return (story.designCycle?.variantCount ?? 0) > 0 ? "Refine UI" : "Generate design";
}

export function storySteps(projectId: string, story: UserStoryItem): CycleStep[] {
  const cycle = story.designCycle;
  const designs = designHref(projectId, story);
  const approved = Boolean(cycle && (cycle.approvedCount > 0 || cycle.roundStatus === "APPROVED"));
  const isCancelled = Boolean(
    cycle && (cycle.activeJob?.status === "CANCELLED" || cycle.roundStatus === "CANCELLED")
  );

  const feature = `/projects/${projectId}/features/${story.id}`;
  const hasScenarios = (story.scenarios?.length ?? 0) > 0;
  // Features from before scenarios existed may already have a prompt or designs.
  const promptReached =
    hasScenarios || Boolean(cycle || story.draftPrompt) || (story.draftStatus ?? "IDLE") !== "IDLE";

  return [
    { key: "feature", label: "Feature", state: "done", href: `${feature}/edit` },
    {
      key: "scenarios",
      label: "Scenarios",
      state: hasScenarios ? "done" : promptReached ? "todo" : "current",
      href: feature,
    },
    {
      key: "prompt",
      label: "Review prompt",
      state: !cycle || isCancelled ? (promptReached ? "current" : "todo") : "done",
      // Approving the prompt again would start another round: open it before designs exist or if cancelled.
      // Opening it drafts a prompt, so it waits for the first scenario.
      href:
        promptReached && (!cycle || isCancelled || cycle.variantCount === 0)
          ? `${feature}/prompt`
          : undefined,
    },
    {
      key: "refine",
      label: designStepLabel(story),
      state: !cycle || isCancelled ? "todo" : approved ? "done" : "current",
      href: designs,
    },
    {
      key: "test",
      label: "Test setup",
      state: approved ? "current" : "todo",
      href: approved ? `/projects/${projectId}/sessions` : undefined,
    },
  ];
}

/** A prompt draft still "running" after this long is treated as stuck. */
const DRAFT_STALE_MS = 15 * 60_000;

/**
 * Where a click on a story goes: its designs once they exist; the prompt only
 * while the AI is drafting it (to follow that draft); else the story itself.
 * Opening the prompt page starts a draft when none is saved, so a plain click
 * must never land there by accident and queue another AI job.
 */
export function storyContinueHref(projectId: string, story: UserStoryItem): string {
  const designs = designHref(projectId, story);
  if (designs) return designs;
  const storyPage = `/projects/${projectId}/features/${story.id}`;
  const drafting =
    (story.draftStatus === "QUEUED" || story.draftStatus === "RUNNING") &&
    // A draft takes minutes: one "running" for longer is stuck, not running.
    (!story.updatedAt || Date.now() - Date.parse(story.updatedAt) < DRAFT_STALE_MS);
  return drafting ? `${storyPage}/prompt` : storyPage;
}

/** "F1", "F2", … in creation order. */
export function storyCode(stories: UserStoryItem[], story: UserStoryItem): string {
  const ordered = [...stories].sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));
  return `F${ordered.findIndex((s) => s.id === story.id) + 1}`;
}

export interface FeatureDescription {
  role: string;
  want: string;
  benefit: string;
  devices: string[];
  screens: string[];
}

/** The narrative and scope lines a feature stores in its `description`. */
export function parseFeatureDescription(description: string | null | undefined): FeatureDescription {
  const parsed: FeatureDescription = { role: "", want: "", benefit: "", devices: [], screens: [] };
  const list = (value: string) =>
    value.split(",").map((s) => s.trim()).filter(Boolean);
  for (const raw of (description ?? "").split("\n")) {
    const line = raw.trim();
    const match = /^(Role|Goal|Benefit|Devices|Screens):\s*(.*)$/.exec(line);
    if (!match) continue;
    const [, key, value] = match;
    if (key === "Role") parsed.role = value;
    else if (key === "Goal") parsed.want = value;
    else if (key === "Benefit") parsed.benefit = value;
    else if (key === "Devices") parsed.devices = list(value);
    else parsed.screens = list(value);
  }
  return parsed;
}

/** The feature's name, or an older story's "I want to…" part: short enough for the sidebar. */
export function storyShortTitle(story: UserStoryItem): string {
  const want = story.title.match(/I want to (.+?)(?:,? so that|$)/i)?.[1];
  const text = want ?? story.title;
  return text.charAt(0).toUpperCase() + text.slice(1);
}
