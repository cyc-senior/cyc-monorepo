"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import {
  useDefaultLayout,
  type GroupImperativeHandle,
  type LayoutStorage,
} from "react-resizable-panels";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { HugeIcon } from "@/components/ui/huge-icon";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import {
  Alert02Icon,
  ArrowRight02Icon,
  Clock01Icon,
  Comment01Icon,
  ComputerIcon,
  DashboardSquare01Icon,
  Loading03Icon,
  SmartPhone01Icon,
  SourceCodeIcon,
  ViewIcon,
} from "@hugeicons/core-free-icons";
import { cn } from "@/lib/utils";
import { serverFieldErrors } from "@/lib/server-field-errors";
import { useStoryBreadcrumbs } from "@/components/layout/use-story-breadcrumbs";
import { useSidebarMode } from "@/contexts/sidebar-context";
import { useJobStream } from "@/components/generation/use-job-stream";
import {
  DEFAULT_VIEWPORT,
  isMobileViewport,
  MOBILE_PRESET,
  PreviewCanvas,
  RESPONSIVE,
  CanvasPin,
  ViewportState,
} from "@/components/generation/PreviewCanvas";
import {
  ChatMessage,
  ChatPanel,
  ComponentCode,
  CodeEmptyState,
  ComponentsBento,
  VersionsPanel,
} from "@/components/generation/RefinePanels";
import {
  DesignComponent,
  extractComponents,
} from "@/components/generation/html-components";
import {
  buildVersions,
  decodeRefinePrompt,
  DesignVersion,
  encodeBatchRefinePrompt,
  findVersion,
  PickedElement,
  PinAnchor,
  PinnedComment,
  SentPins,
  settleSentPins,
  versionName,
  versionSummary,
} from "@/components/generation/versions";
import {
  addedOverrides,
  approveVariant,
  cancelGenerationJob,
  GenerationJob,
  kitName,
  GenerationProgress,
  type KitOverride,
  listRoundJobs,
  listRoundVariants,
  restoreVariant,
  retryGeneration,
  startRefinement,
  generateMore,
  UIVariant,
} from "@/lib/generation-client";
import type { JobStreamState } from "@/components/generation/use-job-stream";
import {
  buildContext,
  getVariantTraces,
  IntentTrace,
  stageLabel,
  useThoughtFocus,
  VariantTrace,
} from "@/components/generation/BuildTrace";
import { Elapsed } from "@/components/generation/Elapsed";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const ACTIVE = new Set(["QUEUED", "RUNNING"]);

/** Active tab look from Figma: lime text and underline. */
const TAB_TRIGGER =
  "h-[25px] gap-1.5 px-2.5 pb-1 data-[state=active]:border-primary-text data-[state=active]:text-primary-text";

function stageText(
  progress: GenerationProgress | null,
  label: string,
  /** A design built from scratch, not a new version of one. */
  building = false
): string {
  switch (progress?.stage) {
    case "started":
    case "thinking":
      return building ? `Planning ${label}…` : `Thinking about the change to ${label}…`;
    case "generating":
      return building ? `Building ${label}…` : `Working on a new version of ${label}…`;
    case "checking":
      return "Checking accessibility…";
    case "repairing":
      return `Fixing ${progress.errors ?? "a few"} issue${progress.errors === 1 ? "" : "s"}…`;
    case "saving":
    case "saved":
      return "Saving the new version…";
    default:
      return "Queued…";
  }
}

const LETTERS = ["A", "B", "C", "D"];

/** Why the designs of a job did not pass, from its check report. */
function failureReason(job: GenerationJob): string | null {
  const issue = job.outputMetadata?.variants?.find((v) => !v.passed)?.issues?.[0];
  if (!issue) return job.error;
  return `${issue.criterion ? `WCAG ${issue.criterion}: ` : ""}${issue.message.split(". Fix:")[0]}`;
}

const toMs = (iso: string | null | undefined) => (iso ? Date.parse(iso) : undefined);

/** One design a build job makes, as far as it got. */
export interface BuildSlot {
  job: GenerationJob;
  /** 1-based, in the order the job makes them. */
  index: number;
  label: string;
  /** Saved: its preview can be shown. */
  variant?: UIVariant;
  /** Being made right now. */
  running: boolean;
  /** Work on it started (live, or stored by the job). */
  started: boolean;
  failed: boolean;
  startedAt?: number;
  endedAt?: number;
}

/**
 * The designs of a build job (not a refinement), with the letter each gets:
 * the saved variant's, else the next free letter of the round (in the order
 * the job saves them), like the backend assigns them.
 */
function buildSlots(
  job: GenerationJob,
  variants: UIVariant[],
  live: JobStreamState | null
): BuildSlot[] {
  const active = ACTIVE.has(job.status);
  const stored = job.outputMetadata?.variants ?? [];
  const taken = new Set(
    variants
      .filter((v) => !v.parentVariantId && v.generationJobId !== job.id && v.label)
      .map((v) => v.label as string)
  );
  const free = LETTERS.filter((l) => !taken.has(l));
  const current = live?.progress?.variant ?? job.outputMetadata?.current?.variant ?? 0;
  const slots: BuildSlot[] = [];
  let saved = 0;
  for (let index = 1; index <= job.variantCount; index++) {
    const out = stored.find((v) => v.variant === index);
    const variant =
      (out?.variantId && variants.find((v) => v.id === out.variantId)) ||
      // Older jobs did not record ids: their designs, in order.
      (!out?.variantId && out?.passed
        ? variants.filter((v) => v.generationJobId === job.id)[saved]
        : undefined) ||
      undefined;
    const label = variant?.label ?? free[saved] ?? LETTERS[index - 1];
    if (variant || out?.passed) saved++;
    const liveTraces = live?.tracesByVariant[index] ?? [];
    const running = active && !out && current === index;
    const started = Boolean(out) || liveTraces.length > 0 || current >= index;
    const startedAt =
      out?.startedAt ??
      live?.startedAtByVariant[index] ??
      (job.outputMetadata?.current?.variant === index ? job.outputMetadata.current.startedAt : undefined);
    const endedAt = out
      ? out.startedAt !== undefined && out.durationMs !== undefined
        ? out.startedAt + out.durationMs
        : undefined
      : active
        ? undefined
        : toMs(job.finishedAt);
    slots.push({
      job,
      index,
      label,
      variant: variant ?? undefined,
      running,
      started,
      failed: Boolean(out && !out.passed),
      startedAt,
      endedAt,
    });
  }
  return slots;
}

/** A refinement makes one new version of its base design, as a build slot. */
function refineSlot(job: GenerationJob, label: string, live: JobStreamState | null): BuildSlot {
  const active = ACTIVE.has(job.status);
  const out = job.outputMetadata?.variants?.find((v) => v.variant === 1);
  const startedAt =
    out?.startedAt ??
    live?.startedAtByVariant[1] ??
    job.outputMetadata?.current?.startedAt ??
    toMs(job.startedAt);
  return {
    job,
    index: 1,
    label,
    running: active && !out,
    // The job row loaded with the page may still say QUEUED: live progress wins.
    started: job.status !== "QUEUED" || Boolean(live?.progress),
    failed: Boolean(out && !out.passed),
    startedAt,
    endedAt:
      out?.startedAt !== undefined && out.durationMs !== undefined
        ? out.startedAt + out.durationMs
        : active
          ? undefined
          : toMs(job.finishedAt),
  };
}

/** "a", "a and b", "a, b and c". */
function listWords(words: string[]): string {
  return words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

/**
 * The request "Use kit style" sends: names each component and the custom
 * properties to remove, e.g. "Restore the default MUI style of the list item
 * button: remove its custom border, border-radius and padding CSS…".
 */
function kitStylePrompt(kit: string, restyled: KitOverride[]): string {
  const one = restyled.length === 1;
  const parts = restyled.map(
    (o) => `the ${o.component.toLowerCase()} (custom ${listWords(o.properties)})`
  );
  return (
    `Restore the default ${kit} style of ${listWords(parts)}: ` +
    `remove the custom CSS that overrides the ${kit} kit for ${one ? "this component" : "each of them"}, ` +
    `in every place ${one ? "it is" : "they are"} used. Keep everything else unchanged.`
  );
}

/**
 * One message per earlier attempt of a job that stopped and was started
 * again (a failed call the queue retried, or a run lost when the server
 * restarted). The latest attempt is told by the job's own messages.
 */
function attemptMessages(job: GenerationJob, offset: number | undefined): ChatMessage[] {
  const runs = job.outputMetadata?.runs ?? [];
  const latest = runs.at(-1);
  // Between attempts the job waits to be retried: its last run has ended.
  const waiting = ACTIVE.has(job.status) && latest?.endedAt !== undefined;
  const earlier = waiting ? runs : runs.slice(0, -1);
  return earlier.map((run) => ({
    id: `${job.id}-run${run.attempt}`,
    role: "ai" as const,
    error: true,
    text: `Attempt ${run.attempt} stopped: ${run.error ?? "it ended early."} ${
      waiting && run === latest ? "Trying again shortly…" : `Started attempt ${run.attempt + 1}.`
    }`,
    timer: { startedAt: run.startedAt, endedAt: run.endedAt ?? null, offset },
  }));
}

/**
 * Messages of a build job: intent, then one per design, then the result.
 * Only what happened and how long it took: the steps themselves are shown in
 * the preview pane while each design is made.
 */
function buildJobMessages(
  job: GenerationJob,
  slots: BuildSlot[],
  live: JobStreamState | null,
  { isFirst, isLast, missing }: { isFirst: boolean; isLast: boolean; missing: string[] }
): ChatMessage[] {
  const messages: ChatMessage[] = [];
  const active = ACTIVE.has(job.status);
  const offset = live?.clockOffset ?? 0;
  const stage = live?.progress?.stage;
  const reading = active && (!stage || stage === "started" || stage === "persona");

  messages.push({
    id: `${job.id}-intent`,
    role: "ai",
    pending: reading,
    text:
      job.status === "QUEUED"
        ? "Queued. Starting soon…"
        : reading
          ? stage === "persona"
            ? "Drafting a persona from your prompt…"
            : "Reading your design intent…"
          : "Read your design intent.",
  });
  messages.push(...attemptMessages(job, offset));

  for (const slot of slots) {
    if (!slot.started) continue;
    const out = job.outputMetadata?.variants?.find((v) => v.variant === slot.index);
    const durationMs = out?.durationMs;
    let text: string;
    if (slot.running) {
      text = `Generating Variant ${slot.label}… ${stageLabel(live?.progress ?? null)}`;
    } else if (out?.passed) {
      text = `Generated Variant ${slot.label}${out.title ? ` (${out.title})` : ""}.`;
    } else if (out) {
      const issue = out.issues?.[0];
      text = `Variant ${slot.label} couldn't pass the design system and accessibility checks${
        issue ? ` (${issue.criterion ? `WCAG ${issue.criterion}: ` : ""}${issue.message.split(". Fix:")[0]})` : ""
      }.`;
    } else {
      text = `Stopped Variant ${slot.label}.`;
    }
    messages.push({
      id: `${job.id}-v${slot.index}`,
      role: "ai",
      pending: slot.running,
      error: slot.failed,
      text,
      timer:
        slot.startedAt !== undefined
          ? { startedAt: slot.startedAt, endedAt: slot.endedAt ?? null, offset }
          : durationMs !== undefined
            ? // Older jobs kept only how long it took.
              { startedAt: 0, endedAt: durationMs }
            : undefined,
    });
  }

  const jobStart = toMs(job.startedAt);
  const jobEnd = toMs(job.finishedAt);
  const total =
    jobStart !== undefined && jobEnd !== undefined
      ? { startedAt: jobStart, endedAt: jobEnd, label: "Total" }
      : undefined;

  if (active) {
    // Cancel sits on the last line that is still working.
    const last = messages.at(-1);
    if (last) {
      last.actions = [{ id: `cancel:${job.id}`, label: "Cancel", variant: "ghost", whileBusy: true }];
    }
    return messages;
  }

  const made = slots.filter((s) => s.variant).map((s) => `Variant ${s.label}`);
  const reason = failureReason(job);
  if (job.status === "SUCCEEDED" && made.length) {
    let text = `${made.join(" and ")} ${made.length > 1 ? "are" : "is"} ready.`;
    if (isLast && missing.length > 0) {
      text += ` ${missing.join(" and ")} couldn't pass the design system and accessibility checks.`;
    } else if (isFirst) {
      text += " Tell me what to change, or pick an element in the preview.";
    }
    messages.push({
      id: `${job.id}-done`,
      role: "ai",
      text,
      timer: total,
      actions:
        isLast && missing.length > 0
          ? [{ id: "regenerate", label: `Generate ${missing.join(" and ")} again` }]
          : undefined,
    });
  } else if (job.status === "FAILED" || job.status === "CANCELLED") {
    const cancelled = job.status === "CANCELLED";
    // Designs this job did not save. Some saved: rebuilding the whole job
    // would duplicate them, so only the missing ones are offered.
    const unmade = slots.filter((s) => !s.variant).map((s) => `Variant ${s.label}`);
    const regenerate =
      isLast && missing.length > 0
        ? [{ id: "regenerate", label: `Generate ${missing.join(" and ")} again` }]
        : [];
    const review = { id: `prompt:${job.id}`, label: "Review prompt", variant: "ghost" as const };
    let text: string;
    let actions: ChatMessage["actions"];
    if (made.length > 0) {
      const kept = `${made.join(" and ")} ${made.length > 1 ? "are" : "is"} ready.`;
      text = cancelled
        ? `Cancelled. ${kept}${unmade.length ? ` ${unmade.join(" and ")} ${unmade.length > 1 ? "were" : "was"} not made.` : ""}`
        : `${kept}${unmade.length ? ` ${unmade.join(" and ")} couldn't be made${reason ? ` (${reason})` : ""}.` : ""}`;
      actions = regenerate.length ? [...regenerate, review] : undefined;
    } else {
      text = cancelled
        ? "Cancelled."
        : `No design passed the checks this time${reason ? ` (${reason})` : ""}.`;
      actions = isLast
        ? [{ id: `retry:${job.id}`, label: cancelled ? "Generate again" : "Try again" }, review]
        : undefined;
    }
    messages.push({
      id: `${job.id}-done`,
      role: "ai",
      error: !cancelled && made.length === 0,
      text,
      timer: total ? { ...total, label: "Stopped after" } : undefined,
      actions,
    });
  }
  return messages;
}

/** The conversation, rebuilt from the round's generation jobs. */
function buildMessages(
  jobs: GenerationJob[],
  lines: ReturnType<typeof buildVersions>,
  variants: UIVariant[],
  liveJobId: string | null,
  live: JobStreamState
): ChatMessage[] {
  const messages: ChatMessage[] = [];
  const builds = jobs.filter((j) => !j.baseVariantId);
  const first = builds[0];
  // Designs the first build was asked for that no build has produced yet.
  const missing = first
    ? LETTERS.slice(0, first.variantCount).filter((label) => !lines[label])
    : [];
  const lastBuild = builds.at(-1);

  for (const job of jobs) {
    const base = findVersion(lines, job.baseVariantId);
    const jobLive = job.id === liveJobId ? live : null;
    if (!job.baseVariantId) {
      if (job !== first) {
        messages.push({
          id: `${job.id}-you`,
          role: "you",
          text: `Generate ${job.variantCount === 1 ? "the missing design" : `${job.variantCount} designs`} again.`,
        });
      }
      messages.push(
        ...buildJobMessages(job, buildSlots(job, variants, jobLive), jobLive, {
          isFirst: job === first,
          isLast: job === lastBuild,
          missing,
        })
      );
      continue;
    }
    const { text, elementKind } = decodeRefinePrompt(job.prompt ?? "");
    messages.push({ id: `${job.id}-you`, role: "you", text, elementKind });

    const label = base?.label ?? "the design";
    const slot = refineSlot(job, base?.label ?? "", jobLive);
    const timer =
      slot.startedAt !== undefined
        ? { startedAt: slot.startedAt, endedAt: slot.endedAt ?? null, offset: jobLive?.clockOffset }
        : undefined;
    messages.push(...attemptMessages(job, jobLive?.clockOffset));
    if (job.status === "SUCCEEDED") {
      const made = findVersion(lines, job.variantIds[0]);
      const rationale = job.outputMetadata?.variants?.find((v) => v.passed)?.rationale;
      // What this change restyled that its base did not: the designer asked
      // for it, so it is kept, but it leaves the selected kit.
      const offKit = made
        ? addedOverrides(made.variant.kitOverrides, base?.variant.kitOverrides)
        : [];
      const kit = kitName(made?.variant.uiLibrary);
      const newest = made ? lines[made.label]?.find((v) => v.isCurrent) : undefined;
      messages.push({
        id: `${job.id}-ai`,
        role: "ai",
        title: `Done in ${made ? versionName(made) : "a new version"}`,
        text: rationale?.trim() ?? "",
        timer,
        warning: offKit.length
          ? {
              title: `Not in the ${kit} kit`,
              items: offKit.map((o) => `${o.component} (${o.properties.join(", ")})`),
              note: `This version no longer matches the selected library for ${
                offKit.length === 1 ? "this component" : "these components"
              }.`,
            }
          : undefined,
        // Going back to the kit refines the newest version, while it still
        // has what this change restyled.
        actions:
          newest && offKit.some((o) => newest.variant.kitOverrides?.some((n) => n.component === o.component))
            ? [{ id: `kit:${newest.variant.id}:${job.id}`, label: "Use kit style" }]
            : undefined,
      });
    } else if (job.status === "FAILED") {
      messages.push({
        id: `${job.id}-ai`,
        role: "ai",
        error: true,
        text: `I couldn't make that change: ${failureReason(job) ?? "the design did not pass its checks"}. ${label} is unchanged.`,
        timer,
      });
    } else if (job.status === "CANCELLED") {
      messages.push({ id: `${job.id}-ai`, role: "ai", text: "Cancelled. Nothing was changed." });
    } else {
      const runs = job.outputMetadata?.runs ?? [];
      // The last attempt stopped: the job waits for the queue to retry it.
      const waiting = runs.at(-1)?.endedAt !== undefined;
      messages.push({
        id: `${job.id}-ai`,
        role: "ai",
        pending: true,
        text: waiting
          ? "Waiting to try again…"
          : `${runs.length > 1 ? `Attempt ${runs.length}. ` : ""}${stageText(jobLive?.progress ?? null, label)}`,
        timer: waiting ? undefined : timer,
        actions: [{ id: `cancel:${job.id}`, label: "Cancel", variant: "ghost", whileBusy: true }],
      });
    }
  }
  return messages;
}

/** Chat panel never narrower than this; the live view never below 50%. */
const CHAT_MIN_PX = 320;

/**
 * First-visit chat width, like commercial AI builders: about a third of the
 * screen, kept between 360px and 640px. The user's drag is remembered after.
 */
function defaultChatWidth(): number {
  if (typeof window === "undefined") return 400;
  return Math.round(Math.min(640, Math.max(360, window.innerWidth * 0.32)));
}

/** localStorage for the split layout; never throws (private mode, blocked storage). */
const safeLocalStorage: LayoutStorage = {
  getItem: (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch {}
  },
};

const DESKTOP_QUERY = "(min-width: 1024px)";

/** Split view from 1024px up; assumed on the server so desktop never flashes tabs. */
function useIsDesktop(): boolean {
  return React.useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(DESKTOP_QUERY);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => true
  );
}

/**
 * `useState` mirrored to sessionStorage: survives a reload of this tab, and is
 * gone when the tab closes. Reads and writes never throw.
 */
function useSessionState<T>(key: string, initial: T) {
  const [value, setValue] = React.useState<T>(() => {
    if (typeof window === "undefined") return initial;
    try {
      const raw = sessionStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : initial;
    } catch {
      return initial;
    }
  });
  React.useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(value));
    } catch {}
  }, [key, value]);
  return [value, setValue] as const;
}

function RefineContent() {
  const params = useParams();
  const router = useRouter();
  useSidebarMode("rail");
  const projectId = params.projectId as string;
  const roundId = params.roundId as string;

  const [variants, setVariants] = React.useState<UIVariant[]>([]);
  const [jobs, setJobs] = React.useState<GenerationJob[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [labelChoice, setLabel] = React.useState("A");
  const [previewed, setPreviewed] = React.useState<Record<string, string | undefined>>({});
  const [leftTab, setLeftTab] = React.useState("chat");
  const [rightTab, setRightTab] = React.useState("preview");
  const [viewport, setViewport] = React.useState<ViewportState>(DEFAULT_VIEWPORT);
  const [pickMode, setPickMode] = React.useState(false);
  const isDesktop = useIsDesktop();
  /** Below 1024px chat and live view are tabs instead of a split. */
  const [narrowTab, setNarrowTab] = React.useState<"chat" | "preview">("chat");
  const splitRef = React.useRef<HTMLDivElement | null>(null);
  const splitApi = React.useRef<GroupImperativeHandle | null>(null);
  const splitLayout = useDefaultLayout({ id: "refine-split", storage: safeLocalStorage });
  /** Double-click on the handle: back to the default chat width. */
  const resetSplit = React.useCallback(() => {
    const width = splitRef.current?.getBoundingClientRect().width;
    if (!width || !splitApi.current) return;
    const chat = Math.min(50, (defaultChatWidth() / width) * 100);
    splitApi.current.setLayout({ chat, canvas: 100 - chat });
  }, []);
  /** A pin dropped on the design whose comment is being written. */
  const [draftPin, setDraftPin] = React.useState<{ element: PickedElement; anchor: PinAnchor } | null>(null);
  const [activePinId, setActivePinId] = React.useState<string | null>(null);
  // Unsent comments live in this tab only (sessionStorage): what was sent is
  // kept by the refinement job itself, so nothing piles up on the device.
  const [pinsByVariant, setPinsByVariant] = useSessionState<Record<string, PinnedComment[]>>(
    `refine_pins:${roundId}`,
    {}
  );
  /** Pins already sent, per base version: shown there as resolved. */
  const [sentByVariant, setSentByVariant] = useSessionState<Record<string, SentPins[]>>(
    `refine_sent:${roundId}`,
    {}
  );
  React.useEffect(() => {
    // Pins were kept in localStorage before; drop that copy.
    try {
      localStorage.removeItem(`refine_pins:${roundId}`);
    } catch {}
  }, [roundId]);
  const [componentId, setComponentId] = React.useState<string | null>(null);
  const [sending, setSending] = React.useState(false);
  const [restoringId, setRestoringId] = React.useState<string | null>(null);
  const [approving, setApproving] = React.useState(false);

  const fetchRound = React.useCallback(
    () =>
      Promise.all([
        listRoundVariants(projectId, roundId),
        listRoundJobs(projectId, roundId),
      ]),
    [projectId, roundId]
  );

  const load = React.useCallback(async () => {
    const [v, j] = await fetchRound();
    setVariants(v);
    setJobs(j);
  }, [fetchRound]);

  React.useEffect(() => {
    let active = true;
    fetchRound()
      .then(([v, j]) => {
        if (!active) return;
        setVariants(v);
        setJobs(j);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setError("Couldn't load the designs of this round.");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchRound]);

  // A refinement in progress (also one started before this page was opened).
  // Any generation in progress: a refinement, or a design generated again.
  const activeJob = jobs.find((j) => ACTIVE.has(j.status)) ?? null;
  const live = useJobStream(projectId, activeJob?.id ?? null);
  const liveStatus = live.snapshot?.status;

  // A build saves each design as soon as it passes: show it right away.
  const savedCount = live.savedVariantIds.length;
  React.useEffect(() => {
    if (savedCount === 0) return;
    let active = true;
    fetchRound()
      .then(([v, j]) => {
        if (!active) return;
        setVariants(v);
        setJobs(j);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [savedCount, fetchRound]);

  // A job that stops and is retried, or starts another attempt, has a new
  // run in its metadata: reload it so each attempt shows as its own message.
  const startedRun = live.run;
  React.useEffect(() => {
    if (!startedRun && liveStatus !== "QUEUED") return;
    let active = true;
    fetchRound()
      .then(([, j]) => {
        if (active) setJobs(j);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [startedRun, liveStatus, fetchRound]);

  /** Stores settled sent pins; failed ones return to the unsent list. */
  const applySettled = React.useCallback(
    (settled: ReturnType<typeof settleSentPins>) => {
      if (!settled) return;
      setSentByVariant(settled.sent);
      if (Object.keys(settled.restore).length === 0) return;
      setPinsByVariant((pins) => {
        const next = { ...pins };
        for (const [variantId, back] of Object.entries(settled.restore)) {
          const current = next[variantId] ?? [];
          // The designer may have pinned the same comment again meanwhile.
          const same = (a: PinnedComment, b: PinnedComment) =>
            a.id === b.id ||
            (a.comment.trim() === b.comment.trim() && a.element.html === b.element.html);
          const fresh = back.filter((pin) => !current.some((other) => same(pin, other)));
          next[variantId] = [...fresh, ...current];
        }
        return next;
      });
    },
    [setPinsByVariant, setSentByVariant]
  );

  const settledJob = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!activeJob || !liveStatus || ACTIVE.has(liveStatus)) return;
    if (settledJob.current === activeJob.id) return;
    settledJob.current = activeJob.id;
    const jobId = activeJob.id;
    // Sent comments become "Applied in vN" on their version; if the
    // refinement failed they go back to the unsent list to send again.
    applySettled(settleSentPins(sentByVariant, (id) => (id === jobId ? liveStatus : undefined)));
    // The refinement finished: show the newest version (or keep the old one if it failed).
    void load().then(() => setPreviewed({}));
  }, [activeJob, liveStatus, load, sentByVariant, applySettled]);

  // Refinements that ended while this page was not following them (closed,
  // reloaded, or the server lost the job): settle their pins from the job
  // list too, or they stay drawn as resolved for a change never made.
  // A job missing from the list (not loaded yet, or just sent) is left alone.
  React.useEffect(() => {
    const known = new Map(jobs.map((j) => [j.id, j.status]));
    applySettled(settleSentPins(sentByVariant, (id) => known.get(id)));
  }, [jobs, sentByVariant, applySettled]);

  const lines = React.useMemo(() => buildVersions(variants), [variants]);
  /** Designs the running build is making and has not saved yet. */
  const activeBuild = activeJob && !activeJob.baseVariantId ? activeJob : null;
  const buildingSlots = React.useMemo(
    () =>
      activeBuild
        ? buildSlots(activeBuild, variants, live).filter((s) => !s.variant && !s.failed)
        : [],
    [activeBuild, variants, live]
  );
  const labels = React.useMemo(
    () => [...new Set([...Object.keys(lines), ...buildingSlots.map((s) => s.label)])].sort(),
    [lines, buildingSlots]
  );
  // While a build runs the pane follows the design being made (the design
  // switch is hidden meanwhile); otherwise the chosen design, else the first.
  const label =
    buildingSlots[0]?.label ??
    (lines[labelChoice] ? labelChoice : (labels[0] ?? labelChoice));
  /** A change being made to the shown design: its trace replaces the preview. */
  const refiningBase = activeJob?.baseVariantId
    ? findVersion(lines, activeJob.baseVariantId)
    : undefined;
  const refining =
    activeJob && refiningBase?.label === label ? refineSlot(activeJob, label, live) : undefined;
  /** The refinement whose progress the designer set aside to look at the design. */
  const [peekJobId, setPeekJobId] = React.useState<string | null>(null);
  const peeking = Boolean(refining && peekJobId === refining.job.id);
  const buildingSlot =
    (peeking ? undefined : refining) ??
    (lines[label] ? undefined : buildingSlots.find((s) => s.label === label));
  /**
   * The right panel's tab. While a design is generated or changed, the shown
   * design is about to be replaced: its components are not browsable then.
   */
  const panelTab = activeJob ? "preview" : rightTab;

  const runningThoughtKey = React.useMemo(() => {
    if (live.progress?.stage === "persona") return "persona";
    for (const [idx, traces] of Object.entries(live.tracesByVariant)) {
      const running = traces.find((t) => t.phase === "thinking" && t.status === "running");
      if (running) return `v${idx}-${running.id}`;
    }
    return null;
  }, [live.progress, live.tracesByVariant]);
  const [openThoughtKey, toggleThought] = useThoughtFocus(runningThoughtKey, !activeJob);
  const line = lines[label] ?? [];
  const current = line.at(-1);
  const shown = findVersion(lines, previewed[label]) ?? current;
  const shownIndex = shown ? line.indexOf(shown) : -1;
  const shownName = shown ? versionName(shown) : null;

  useStoryBreadcrumbs(projectId, jobs[0]?.inputSnapshot?.stories?.[0]?.id, "design");

  const shownHtml = shown?.variant.html ?? null;
  // Finding components parses the whole design: done in a deferred render, so
  // the tab opens at once and shows a skeleton meanwhile.
  const componentsTab = React.useDeferredValue(panelTab);
  const componentsHtml = React.useDeferredValue(shownHtml);
  const componentsLoading =
    panelTab === "components" && (componentsTab !== "components" || componentsHtml !== shownHtml);
  const components = React.useMemo<DesignComponent[]>(
    () =>
      componentsTab === "components" && componentsHtml ? extractComponents(componentsHtml) : [],
    [componentsTab, componentsHtml]
  );
  const selectedComponent = components.find((c) => c.id === componentId) ?? null;

  const renderVariantTrace = React.useCallback(
    (slot: BuildSlot, className?: string) => {
      const { designSystem, standard } = buildContext(slot.job);
      const isLive = slot.job.id === activeJob?.id;
      const out = slot.job.outputMetadata?.variants?.find((v) => v.variant === slot.index);
      const thought = isLive
        ? (live.thoughtsByVariant[slot.index] ??
          (live.progress?.variant === slot.index ? live.progress.thought : undefined))
        : undefined;
      const items = getVariantTraces(
        slot.index,
        slot.label,
        standard,
        isLive ? (live.tracesByVariant[slot.index] ?? []) : [],
        out,
        thought,
        slot.running
      );
      return (
        <VariantTrace
          items={items}
          index={slot.index}
          standard={standard}
          designSystem={designSystem}
          outputVariant={out}
          openThoughtKey={openThoughtKey}
          onToggleThought={toggleThought}
          className={className}
        />
      );
    },
    [activeJob?.id, live, openThoughtKey, toggleThought]
  );

  const messages = React.useMemo(
    () =>
      buildMessages(jobs, lines, variants, activeJob?.id ?? null, live),
    [jobs, lines, variants, activeJob?.id, live]
  );

  const allVersions = React.useMemo(
    () =>
      // A design still being built has a label but no saved versions yet.
      labels.flatMap((l) => [...(lines[l] ?? [])].reverse()),
    [labels, lines]
  );
  const summaries = React.useMemo(
    () => Object.fromEntries(allVersions.map((v) => [v.variant.id, versionSummary(v, jobs)])),
    [allVersions, jobs]
  );

  const showVersion = (version: DesignVersion) => {
    setLabel(version.label);
    setPreviewed((prev) => ({ ...prev, [version.label]: version.variant.id }));
    setDraftPin(null);
    setActivePinId(null);
    setComponentId(null);
  };

  const switchLabel = (next: string) => {
    setLabel(next);
    setDraftPin(null);
    setActivePinId(null);
    setPickMode(false);
    setComponentId(null);
  };

  /** Comment mode: a click on the design drops a pin and opens its comment box. */
  const handlePick = React.useCallback((element: PickedElement, anchor: PinAnchor) => {
    setDraftPin({ element, anchor });
    setActivePinId(null);
    setLeftTab("chat");
  }, []);

  /** "Generate B again": the first build's prompt and stories, for the missing designs. */
  /** Cancel (asked first), try again, or back to the prompt of a job. */
  const handleJobAction = async (kind: string, jobId: string) => {
    const job = jobs.find((j) => j.id === jobId);
    if (!job) return;
    if (kind === "cancel") {
      setCancelJobId(jobId);
      return;
    }
    if (kind === "prompt") {
      const storyId = job.inputSnapshot?.stories?.[0]?.id;
      router.push(storyId ? `/projects/${projectId}/features/${storyId}/prompt` : `/projects/${projectId}`);
      return;
    }
    if (kind !== "retry") return;
    setSending(true);
    setError(null);
    try {
      const next = await retryGeneration(projectId, job);
      setJobs((prev) => [...prev, next]);
    } catch {
      setError("Couldn't start the generation again.");
    } finally {
      setSending(false);
    }
  };

  const [cancelJobId, setCancelJobId] = React.useState<string | null>(null);
  const [cancelling, setCancelling] = React.useState(false);
  const confirmCancel = async () => {
    if (!cancelJobId) return;
    setCancelling(true);
    setError(null);
    try {
      await cancelGenerationJob(projectId, cancelJobId);
      await load();
    } catch {
      setError("Couldn't cancel the generation. Try again.");
    } finally {
      setCancelling(false);
      setCancelJobId(null);
    }
  };

  /**
   * Asks for the kit's style back on the newest version (`variantId`), for
   * the components the refinement `jobId` restyled (still restyled there).
   */
  const handleUseKitStyle = async (variantId: string, jobId: string) => {
    const variant = variants.find((v) => v.id === variantId);
    const job = jobs.find((j) => j.id === jobId);
    const made = variants.find((v) => v.id === job?.variantIds[0]);
    const base = variants.find((v) => v.id === job?.baseVariantId);
    const changed = addedOverrides(made?.kitOverrides, base?.kitOverrides);
    const restyled = (variant?.kitOverrides ?? []).filter((o) =>
      changed.some((c) => c.component === o.component)
    );
    if (!variant || restyled.length === 0) return;
    const kit = kitName(variant.uiLibrary);
    setSending(true);
    setError(null);
    try {
      const job = await startRefinement(projectId, roundId, {
        prompt: kitStylePrompt(kit, restyled),
        baseVariantId: variant.id,
        storyIds: variant.storyIds,
      });
      setJobs((prev) => [...prev, job]);
    } catch {
      setError("Couldn't ask for the kit style. Try again.");
    } finally {
      setSending(false);
    }
  };

  const handleAction = async (actionId: string) => {
    const [kind, jobId, extra] = actionId.split(":");
    if (kind === "kit" && jobId && extra) return handleUseKitStyle(jobId, extra);
    if (jobId) return handleJobAction(kind, jobId);
    if (actionId !== "regenerate") return;
    const first = jobs.find((j) => !j.baseVariantId);
    if (!first) return;
    const missing = ["A", "B", "C", "D"].slice(0, first.variantCount).filter((l) => !lines[l]);
    if (missing.length === 0) return;
    setSending(true);
    setError(null);
    try {
      const job = await generateMore(projectId, roundId, {
        prompt: first.prompt ?? first.inputSnapshot?.prompt ?? "",
        variantCount: missing.length,
        storyIds: first.inputSnapshot?.stories?.map((s) => s.id),
      });
      setJobs((prev) => [...prev, job]);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg ?? "Couldn't start the generation. Try again.");
    } finally {
      setSending(false);
    }
  };

  const shownVariantId = shown?.variant.id ?? "";
  const currentPins = React.useMemo(
    () => (shownVariantId ? (pinsByVariant[shownVariantId] ?? []) : []),
    [pinsByVariant, shownVariantId]
  );

  const handleSaveDraft = React.useCallback(
    (comment: string) => {
      if (!draftPin || !shownVariantId) return;
      const pin: PinnedComment = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        element: draftPin.element,
        anchor: draftPin.anchor,
        comment,
      };
      setPinsByVariant((prev) => ({
        ...prev,
        [shownVariantId]: [...(prev[shownVariantId] ?? []), pin],
      }));
      setDraftPin(null);
    },
    [draftPin, shownVariantId, setPinsByVariant]
  );

  const handleRemovePin = React.useCallback(
    (pinId: string) => {
      if (!shownVariantId) return;
      setPinsByVariant((prev) => ({
        ...prev,
        [shownVariantId]: (prev[shownVariantId] ?? []).filter((p) => p.id !== pinId),
      }));
      setActivePinId((id) => (id === pinId ? null : id));
    },
    [shownVariantId, setPinsByVariant]
  );

  // Esc: close the comment box first, then leave comment mode.
  React.useEffect(() => {
    if (!pickMode && !draftPin && !activePinId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (draftPin) setDraftPin(null);
      else if (activePinId) setActivePinId(null);
      else setPickMode(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pickMode, draftPin, activePinId]);

  // Unsent comments are lost with the tab: ask before it closes or reloads.
  const hasUnsent = Boolean(draftPin) || Object.values(pinsByVariant).some((pins) => pins.length > 0);
  React.useEffect(() => {
    if (!hasUnsent) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [hasUnsent]);

  /** Pins drawn on the shown version: unsent ones, then sent ones as resolved. */
  const canvasPins = React.useMemo<CanvasPin[]>(() => {
    const unsent = currentPins.map((pin, idx) => ({
      id: pin.id,
      number: idx + 1,
      kind: pin.element.kind,
      comment: pin.comment,
      anchor: pin.anchor,
    }));
    const sent = (sentByVariant[shownVariantId] ?? []).flatMap((entry) => {
      const made = variants.find((v) => v.generationJobId === entry.jobId);
      const madeVersion = made ? findVersion(lines, made.id) : undefined;
      const resolvedLabel =
        entry.status === "applied"
          ? madeVersion
            ? `Applied in ${versionName(madeVersion)}`
            : "Applied"
          : "Sent to Designer";
      return entry.pins.map((pin, idx) => ({
        id: `${entry.jobId}-${pin.id}`,
        number: idx + 1,
        kind: pin.element.kind,
        comment: pin.comment,
        anchor: pin.anchor,
        resolvedLabel,
      }));
    });
    return [...unsent, ...sent];
  }, [currentPins, sentByVariant, shownVariantId, variants, lines]);

  const handleSend = async (text: string): Promise<boolean | string> => {
    if (!shown) return false;
    setSending(true);
    setError(null);
    try {
      const job = await startRefinement(projectId, roundId, {
        prompt: encodeBatchRefinePrompt(text, null, currentPins),
        baseVariantId: shown.variant.id,
        storyIds: shown.variant.storyIds,
      });
      setJobs((prev) => [...prev, job]);
      setDraftPin(null);
      setActivePinId(null);
      setPickMode(false);
      if (currentPins.length > 0) {
        const baseId = shown.variant.id;
        setSentByVariant((prev) => ({
          ...prev,
          [baseId]: [...(prev[baseId] ?? []), { jobId: job.id, pins: currentPins, status: "sent" }],
        }));
      }
      setPinsByVariant((prev) => {
        const next = { ...prev };
        delete next[shown.variant.id];
        return next;
      });
      return true;
    } catch (err: unknown) {
      const server = serverFieldErrors(err, ["prompt"], {
        fallback: "Couldn't send the change.",
        labels: { prompt: "Change request" },
      });
      setError(server.formError);
      // A message about the text itself goes under the chat input.
      return server.fieldErrors.prompt ?? false;
    } finally {
      setSending(false);
    }
  };

  const handleRestore = async (version: DesignVersion) => {
    const head = lines[version.label]?.at(-1);
    if (!head) return;
    setRestoringId(version.variant.id);
    setError(null);
    try {
      const restored = await restoreVariant(projectId, version.variant, head.variant);
      await load();
      setLabel(version.label);
      setPreviewed((prev) => ({ ...prev, [version.label]: restored.id }));
    } catch {
      setError(`Couldn't restore ${versionName(version)}.`);
    } finally {
      setRestoringId(null);
    }
  };

  const handleReadyToTest = async () => {
    setApproving(true);
    setError(null);
    try {
      for (const l of labels) {
        const head = lines[l]?.at(-1);
        if (head && head.variant.status !== "APPROVED") {
          await approveVariant(projectId, head.variant.id);
        }
      }
      router.push(`/projects/${projectId}`);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg ?? "Couldn't approve the designs for testing.");
      setApproving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex w-full justify-center py-24">
        <HugeIcon icon={Loading03Icon} size={24} className="animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!shown && jobs.length === 0) {
    return (
      <div className="flex w-full flex-col items-center gap-4 px-10 py-24 text-center">
        <p className="text-muted-foreground">{error ?? "No designs to refine in this round yet."}</p>
        <Button asChild variant="outline">
          <Link href={`/projects/${projectId}`}>Back to project</Link>
        </Button>
      </div>
    );
  }

  const mobile = isMobileViewport(viewport);

  /** The design being made: its steps, in a card sized like the old Generating page's. */
  const paneJob = buildingSlot?.job;
  const paneContext = paneJob ? buildContext(paneJob) : null;
  const firstStarted = buildingSlots.find((s) => s.started);
  const buildPane = (
    <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto p-2">
      {buildingSlot && paneJob && paneContext ? (
        <div className="flex max-h-full min-h-[300px] w-full max-w-[500px] flex-col gap-4 overflow-y-auto rounded-[14px] border border-border bg-card p-5 shadow-sm sm:p-6">
          <div className="flex items-center justify-between gap-3 border-b border-border/60 pb-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className={cn(
                  "size-2.5 shrink-0 rounded-full",
                  buildingSlot.label === "A" ? "bg-design-a" : "bg-design-b"
                )}
                aria-hidden="true"
              />
              <div className="flex min-w-0 flex-col">
                <h2 className="font-heading text-lg font-medium leading-6 text-foreground">
                  Variant {buildingSlot.label}
                </h2>
                {refining && buildingSlot === refining && (
                  <p className="truncate text-xs text-muted-foreground">
                    New version of {shownName ?? "this design"}
                  </p>
                )}
              </div>
            </div>
            <span className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-muted-foreground" aria-live="polite">
              {buildingSlot.running && (
                <HugeIcon icon={Loading03Icon} size={14} className="animate-spin text-foreground" />
              )}
              {buildingSlot.running ? stageLabel(live.progress) : "Waiting"}
              {buildingSlot.startedAt !== undefined && (
                <Elapsed since={buildingSlot.startedAt} until={buildingSlot.endedAt ?? null} offset={live.clockOffset} />
              )}
            </span>
          </div>
          {buildingSlot.started ? (
            renderVariantTrace(buildingSlot)
          ) : !firstStarted && !paneJob.baseVariantId ? (
            // Before the first design: reading the intent (and drafting a persona).
            <IntentTrace
              job={paneJob}
              progress={live.progress}
              personaThought={live.personaThought}
              designSystem={paneContext.designSystem}
              standard={paneContext.standard}
              openThoughtKey={openThoughtKey}
              onToggleThought={toggleThought}
            />
          ) : (
            <p className="m-auto text-center text-xs text-muted-foreground">
              {paneJob.baseVariantId
                ? "Starting the change…"
                : firstStarted
                  ? `Waiting for Variant ${firstStarted.label} to finish.`
                  : "Starting…"}
            </p>
          )}
          {refining && buildingSlot === refining && shown && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPeekJobId(refining.job.id)}
              className="mt-auto h-7 w-fit rounded-[10px] px-2.5 text-xs"
            >
              Show {shownName} while you wait
            </Button>
          )}
        </div>
      ) : (
        <p className="max-w-sm text-center text-sm text-muted-foreground">
          No design to preview yet. The chat says what happened and what you can do next.
        </p>
      )}
    </div>
  );

  // Chat (refine) panel and live view, shared by the resizable split
  // (desktop) and the Chat / Preview tabs (narrow screens).
  const chatSection = (
    <section className="flex h-full min-h-0 min-w-0 flex-col gap-4 overflow-hidden bg-background p-6">
          {panelTab === "components" ? (
            <Tabs value="code" className="flex min-h-0 flex-1 flex-col gap-4">
              <TabsList variant="line" className="w-auto gap-0 border-b-0">
                <TabsTrigger value="code" className={TAB_TRIGGER}>
                  <HugeIcon icon={SourceCodeIcon} size={16} />
                  Code
                </TabsTrigger>
              </TabsList>
              <TabsContent value="code" className="flex min-h-0 flex-col gap-3">
                {selectedComponent ? (
                  <>
                    <ComponentCode component={selectedComponent} />
                    <p className="text-sm leading-5 text-muted-foreground">
                      Pick another component to see its code.
                    </p>
                  </>
                ) : (
                  <CodeEmptyState />
                )}
              </TabsContent>
            </Tabs>
          ) : (
            <Tabs
              value={leftTab}
              onValueChange={setLeftTab}
              className="flex min-h-0 flex-1 flex-col gap-4"
            >
              <TabsList variant="line" className="w-auto gap-0 border-b-0">
                <TabsTrigger value="chat" className={TAB_TRIGGER}>
                  <HugeIcon icon={Comment01Icon} size={16} />
                  Chat
                </TabsTrigger>
                <TabsTrigger value="versions" className={TAB_TRIGGER}>
                  <HugeIcon icon={Clock01Icon} size={16} />
                  Versions
                </TabsTrigger>
              </TabsList>
              <TabsContent value="chat" className="flex min-h-0 flex-col">
                <ChatPanel
                  messages={messages}
                  label={label}
                  pins={currentPins}
                  activePinId={activePinId}
                  pickMode={pickMode}
                  onTogglePick={() => {
                    setPickMode((on) => !on);
                    setRightTab("preview");
                    setNarrowTab("preview");
                  }}
                  onFocusPin={(id) => {
                    setRightTab("preview");
                    setNarrowTab("preview");
                    setDraftPin(null);
                    setActivePinId(id);
                  }}
                  onRemovePin={handleRemovePin}
                  onSend={handleSend}
                  onAction={handleAction}
                  sending={sending}
                  disabled={Boolean(activeJob)}
                />
              </TabsContent>
              <TabsContent value="versions" className="flex min-h-0 flex-col">
                <VersionsPanel
                  versions={allVersions}
                  summaries={summaries}
                  previewedId={shown?.variant.id ?? ""}
                  restoringId={restoringId}
                  onPreview={showVersion}
                  onRestore={handleRestore}
                />
              </TabsContent>
            </Tabs>
          )}
    </section>
  );
  const canvasSection = (
    <section className="flex h-full min-h-0 min-w-0 flex-col gap-4 overflow-hidden bg-background p-4">
          <Tabs value={panelTab} onValueChange={setRightTab} className="flex min-h-0 flex-1 flex-col gap-4">
            <TabsList variant="line" className="gap-0">
              <TabsTrigger value="preview" className={cn(TAB_TRIGGER, "flex-1")}>
                <HugeIcon icon={ViewIcon} size={16} />
                Preview
              </TabsTrigger>
              <TabsTrigger value="components" disabled={!shown || Boolean(activeJob)} className={cn(TAB_TRIGGER, "flex-1")}>
                <HugeIcon icon={DashboardSquare01Icon} size={16} />
                Components
              </TabsTrigger>
            </TabsList>

            {/* Toolbar: hidden while a design is being made (nothing to switch to yet) */}
            <div
              hidden={Boolean(buildingSlot)}
              className="flex w-full min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2"
            >
              {shown ? (
              <Select
                value={shown.variant.id}
                onValueChange={(id) => {
                  const v = findVersion(lines, id);
                  if (v) showVersion(v);
                }}
              >
                <SelectTrigger
                  aria-label="Version"
                  className="h-9 w-[150px] rounded-[10px] border-border bg-background px-2.5 shadow-xs"
                >
                  <span className="truncate">Version: {versionName(shown)}</span>
                </SelectTrigger>
                <SelectContent>
                  {[...line].reverse().map((v) => (
                    <SelectItem key={v.variant.id} value={v.variant.id}>
                      {versionName(v)}
                      {v.isCurrent ? " (current)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              ) : (
                <span className="flex h-9 items-center text-sm text-muted-foreground">
                  {buildingSlot ? `Building Variant ${buildingSlot.label}` : "No design yet"}
                </span>
              )}

              <div className="flex gap-1" role="group" aria-label="Device">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-pressed={!mobile}
                  aria-label="Desktop"
                  onClick={() => setViewport((v) => ({ ...v, presetId: RESPONSIVE, zoom: "fit" }))}
                  className={cn("size-8 rounded-[10px]", !mobile && "bg-primary-subtle hover:bg-primary-subtle")}
                >
                  <HugeIcon icon={ComputerIcon} size={16} />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-pressed={mobile}
                  aria-label="Mobile"
                  onClick={() => setViewport((v) => ({ ...v, presetId: MOBILE_PRESET, zoom: "fit" }))}
                  className={cn("size-8 rounded-[10px]", mobile && "bg-primary-subtle hover:bg-primary-subtle")}
                >
                  <HugeIcon icon={SmartPhone01Icon} size={16} />
                </Button>
              </div>

              <div className="flex rounded-[10px] bg-muted p-[3px]" role="tablist" aria-label="Design">
                {labels.map((l) => {
                  const active = l === label;
                  return (
                    <button
                      key={l}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => switchLabel(l)}
                      className={cn(
                        "flex h-[25px] items-center rounded-[10px] px-2.5 text-sm font-medium cursor-pointer",
                        active
                          ? cn("shadow-sm", l === "A" ? "bg-design-a-subtle text-design-a-text" : "bg-design-b-subtle text-design-b-text")
                          : "text-muted-foreground"
                      )}
                    >
                      {l}
                    </button>
                  );
                })}
              </div>
            </div>

            <TabsContent value="preview" className="flex min-h-0 flex-col gap-2">
              {peeking && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setPeekJobId(null)}
                  className="h-7 w-fit gap-1.5 rounded-[10px] px-2.5 text-xs"
                >
                  <HugeIcon icon={Loading03Icon} size={14} className="animate-spin" />
                  New version in progress. Show progress
                </Button>
              )}
              {shown && !buildingSlot ? (
              <PreviewCanvas
                html={shown.variant.html ?? ""}
                documentKey={shown.variant.id}
                viewport={viewport}
                onViewportChange={setViewport}
                pickMode={pickMode}
                onPick={handlePick}
                pins={canvasPins}
                draft={draftPin ? { kind: draftPin.element.kind, anchor: draftPin.anchor } : null}
                activePinId={activePinId}
                onSaveDraft={handleSaveDraft}
                onCancelDraft={() => setDraftPin(null)}
                onActivatePin={(id) => {
                  setDraftPin(null);
                  setActivePinId(id);
                }}
                onRemovePin={handleRemovePin}
                canGoBack={shownIndex > 0}
                canGoForward={shownIndex >= 0 && shownIndex < line.length - 1}
                onBack={() => shownIndex > 0 && showVersion(line[shownIndex - 1])}
                onForward={() => shownIndex < line.length - 1 && showVersion(line[shownIndex + 1])}
              />
              ) : (
                buildPane
              )}
            </TabsContent>
            <TabsContent value="components" className="flex min-h-0 flex-col">
              {shown && (
              <ComponentsBento
                designHtml={shown.variant.html ?? ""}
                components={components}
                loading={componentsLoading}
                selectedId={componentId}
                onSelect={(c) => setComponentId(c.id)}
                kitOverrides={shown.variant.kitOverrides}
                uiLibrary={shown.variant.uiLibrary}
              />
              )}
            </TabsContent>
          </Tabs>

          <div className="flex items-center justify-end">
            <Button
              type="button"
              onClick={handleReadyToTest}
              disabled={approving || Boolean(activeJob) || labels.every((l) => !lines[l])}
              className="h-8 gap-1 rounded-[10px] px-2.5"
            >
              {approving ? "Approving…" : "Ready to test"}
              <HugeIcon icon={ArrowRight02Icon} size={16} />
            </Button>
          </div>
    </section>
  );

  return (
    // Full-height panels under the header, never wider than the viewport;
    // only the chat list and the canvas scroll.
    <div className="flex h-full w-full min-w-0 flex-col overflow-hidden">
      {error && (
        <Alert variant="destructive" className="m-4 mb-0 w-auto">
          <HugeIcon icon={Alert02Icon} size={16} />
          <AlertTitle>Something went wrong</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {isDesktop ? (
        // Draggable split: chat 320px..50%, live view always at least 50%.
        <ResizablePanelGroup
          orientation="horizontal"
          id="refine-split"
          elementRef={splitRef}
          groupRef={splitApi}
          defaultLayout={splitLayout.defaultLayout}
          onLayoutChanged={splitLayout.onLayoutChanged}
          className="min-h-0 min-w-0 flex-1"
        >
          <ResizablePanel id="chat" defaultSize={defaultChatWidth()} minSize={CHAT_MIN_PX} maxSize="50" className="min-w-0">
            {chatSection}
          </ResizablePanel>
          <ResizableHandle
            withHandle
            onDoubleClick={resetSplit}
            title="Drag to resize. Double-click to reset."
          />
          <ResizablePanel id="canvas" minSize="50" className="min-w-0">
            {canvasSection}
          </ResizablePanel>
        </ResizablePanelGroup>
      ) : (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div role="tablist" aria-label="Refine view" className="flex shrink-0 gap-1 border-b border-border px-4 py-2">
            {(["chat", "preview"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={narrowTab === tab}
                onClick={() => setNarrowTab(tab)}
                className={cn(
                  "h-8 flex-1 cursor-pointer rounded-[10px] text-sm font-medium",
                  narrowTab === tab ? "bg-primary-subtle text-primary-text" : "text-muted-foreground"
                )}
              >
                {tab === "chat" ? "Chat" : "Preview"}
              </button>
            ))}
          </div>
          <div className="min-h-0 min-w-0 flex-1">{narrowTab === "chat" ? chatSection : canvasSection}</div>
        </div>
      )}

      <Dialog open={cancelJobId !== null} onOpenChange={(open) => !open && setCancelJobId(null)}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Cancel generation?</DialogTitle>
            <DialogDescription>
              Designs already finished are kept. The one being made now is dropped.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCancelJobId(null)} disabled={cancelling}>
              Keep generating
            </Button>
            <Button type="button" variant="destructive" onClick={() => void confirmCancel()} disabled={cancelling}>
              {cancelling ? "Cancelling…" : "Cancel generation"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}

export default function RefineABPage() {
  return (
    <React.Suspense fallback={null}>
      <RefineContent />
    </React.Suspense>
  );
}
