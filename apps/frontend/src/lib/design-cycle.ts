import type { UserStoryItem } from "@/lib/project-client";

/** One user story is one design cycle: these are its steps. */
export type CycleStepKey = "prompt" | "refine" | "test";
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
function designHref(projectId: string, story: UserStoryItem): string | undefined {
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

  return [
    {
      key: "prompt",
      label: "Review prompt",
      state: !cycle || isCancelled ? "current" : "done",
      // Approving the prompt again would start another round: open it before designs exist or if cancelled.
      href:
        !cycle || isCancelled || cycle.variantCount === 0
          ? `/projects/${projectId}/stories/${story.id}/prompt`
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
  const storyPage = `/projects/${projectId}/stories/${story.id}`;
  const drafting =
    (story.draftStatus === "QUEUED" || story.draftStatus === "RUNNING") &&
    // A draft takes minutes: one "running" for longer is stuck, not running.
    (!story.updatedAt || Date.now() - Date.parse(story.updatedAt) < DRAFT_STALE_MS);
  return drafting ? `${storyPage}/prompt` : storyPage;
}

/** "US1", "US2", … in creation order. */
export function storyCode(stories: UserStoryItem[], story: UserStoryItem): string {
  const ordered = [...stories].sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));
  return `US${ordered.findIndex((s) => s.id === story.id) + 1}`;
}

/** The story's "I want to…" part, which reads best in a narrow sidebar. */
export function storyShortTitle(story: UserStoryItem): string {
  const want = story.title.match(/I want to (.+?)(?:,? so that|$)/i)?.[1];
  const text = want ?? story.title;
  return text.charAt(0).toUpperCase() + text.slice(1);
}
