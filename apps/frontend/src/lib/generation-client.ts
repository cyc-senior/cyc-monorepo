import { API_URL, apiFetch, clearApiCache } from "@/lib/api-client";
import { fetchSse, readSseStream } from "@/lib/sse";

/** Backend generation job lifecycle. */
export type GenerationJobStatus =
  | "QUEUED"
  | "RUNNING"
  | "SUCCEEDED"
  | "FAILED"
  | "CANCELLED";

export type GenerationStage =
  | "started"
  | "persona"
  | "thinking"
  | "generating"
  | "checking"
  | "repairing"
  | "saving"
  /** One design was saved (`variantId`): it can be opened now. */
  | "saved";

/** Live progress sent over SSE while a job runs. */
export interface GenerationProgress {
  stage: GenerationStage;
  /** 1-based variant being worked on. */
  variant?: number;
  of: number;
  attempt?: number;
  receivedChars?: number;
  thoughtChars?: number;
  /** Live reasoning or thinking text emitted by the model. */
  thought?: string;
  /** When work on this variant started (server epoch ms). */
  startedAt?: number;
  /** The design saved (stage `saved`). */
  variantId?: string;
  /** Errors found by the last check. */
  errors?: number;
  /** Which attempt at the job this is, from 1 (stage `started`). */
  run?: number;
}

/** A UI kit component a design restyles: it no longer follows the kit there. */
export interface KitOverride {
  /** Readable name, e.g. "List item button". */
  component: string;
  /** Visual properties changed, e.g. ["border", "border-radius"]. */
  properties: string[];
  /** Text in the restyled elements' markup (`MuiCard-`, `data-slot="card"`). */
  match: string;
}

/** The selected UI kit's name as designers know it. */
export function kitName(uiLibrary: string | undefined): string {
  return uiLibrary === "SHADCN" ? "shadcn/ui" : uiLibrary === "MUI" ? "MUI" : "UI kit";
}

/**
 * What `next` restyles that `base` did not: new components, or new
 * properties of ones already restyled. A refinement reports only these.
 */
export function addedOverrides(next: KitOverride[] = [], base: KitOverride[] = []): KitOverride[] {
  return next.flatMap((override) => {
    const before = base.find((b) => b.component === override.component);
    const properties = override.properties.filter((p) => !before?.properties.includes(p));
    return properties.length ? [{ ...override, properties }] : [];
  });
}

/** One attempt at a job: the queue retries failed jobs and re-runs lost ones. */
export interface JobRun {
  attempt: number;
  /** Server epoch ms. */
  startedAt: number;
  /** Server epoch ms; missing while it runs. */
  endedAt?: number;
  /** Why it stopped; missing when it finished. */
  error?: string;
}

/** What the prompt template used; only the fields the UI reads. */
export interface GenerationInputSnapshot {
  prompt?: string;
  synthesizePersona?: boolean;
  intent?: {
    designSystem?: string;
    designStandards?: string[];
  };
  stories?: Array<{ id: string; title: string }>;
}

export interface GenerationOutputVariant {
  variant: number;
  passed: boolean;
  attempts: number;
  title?: string;
  rationale?: string;
  thought?: string;
  issues?: Array<{ message: string; criterion?: string }>;
  /** Accessibility/markup warnings left in a passed design. */
  warnings?: number;
  /** What the sanitizer removed (scripts, handlers, external resources…). */
  removed?: string[];
  /** Measured time in the model's reasoning phase (jobs since the trace update). */
  thinkingMs?: number;
  /** Measured time to build and check this design. */
  durationMs?: number;
  /** Real completion tokens billed for this design. */
  completionTokens?: number;
  /** When work on this design started (server epoch ms; newer jobs only). */
  startedAt?: number;
  /** The design saved from it, if it passed (newer jobs only). */
  variantId?: string;
}

export interface GenerationJob {
  id: string;
  roundId: string;
  status: GenerationJobStatus;
  prompt: string | null;
  baseVariantId: string | null;
  variantCount: number;
  uiLibrary: string;
  inputSnapshot: GenerationInputSnapshot | null;
  outputMetadata: {
    variants?: GenerationOutputVariant[];
    personaThought?: string;
    /** The design being made right now, while the job runs. */
    current?: { variant: number; startedAt: number };
    /** Each attempt at the job (a retry is a new one), oldest first. */
    runs?: JobRun[];
  } | null;
  error: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  variantIds: string[];
  createdAt: string;
}

export interface UIVariant {
  id: string;
  roundId: string;
  generationJobId: string | null;
  parentVariantId: string | null;
  name: string;
  label: string | null;
  status: "DRAFT" | "READY" | "APPROVED" | "ARCHIVED";
  /** Sanitized, script-free HTML document. */
  html: string | null;
  storyIds: string[];
  /** The design system the design uses ("MUI", "SHADCN"). */
  uiLibrary?: string;
  /** Kit components this design restyles (it no longer follows the kit there). */
  kitOverrides?: KitOverride[];
  createdAt: string;
}

interface Page<T> {
  data: T[];
  total: number;
}

const MAX_PAGE = 100;

export function getGenerationJob(
  projectId: string,
  jobId: string
): Promise<GenerationJob> {
  return apiFetch<GenerationJob>(
    `/projects/${projectId}/generation-jobs/${jobId}`
  );
}

/** Jobs of a round, oldest first. */
export async function listRoundJobs(
  projectId: string,
  roundId: string
): Promise<GenerationJob[]> {
  const page = await apiFetch<Page<GenerationJob>>(
    `/projects/${projectId}/rounds/${roundId}/generation-jobs`,
    { params: { limit: MAX_PAGE } }
  );
  return [...page.data].reverse();
}

/** Variants of a round, oldest first. */
export async function listRoundVariants(
  projectId: string,
  roundId: string
): Promise<UIVariant[]> {
  const page = await apiFetch<Page<UIVariant>>(
    `/projects/${projectId}/rounds/${roundId}/variants`,
    { params: { limit: MAX_PAGE } }
  );
  return page.data;
}

export function getVariant(
  projectId: string,
  variantId: string
): Promise<UIVariant> {
  return apiFetch<UIVariant>(`/projects/${projectId}/variants/${variantId}`);
}

export function cancelGenerationJob(
  projectId: string,
  jobId: string
): Promise<GenerationJob> {
  return apiFetch<GenerationJob>(
    `/projects/${projectId}/generation-jobs/${jobId}/cancel`,
    { method: "POST", data: {} }
  );
}

export interface RefineRequest {
  prompt: string;
  baseVariantId: string;
  storyIds?: string[];
}

/** Asks for one new version of `baseVariantId`. */
export function startRefinement(
  projectId: string,
  roundId: string,
  request: RefineRequest
): Promise<GenerationJob> {
  return apiFetch<GenerationJob>(
    `/projects/${projectId}/rounds/${roundId}/generation-jobs`,
    {
      method: "POST",
      data: {
        ...request,
        variantCount: 1,
        synthesizePersona: false,
        idempotencyKey: crypto.randomUUID(),
      },
    }
  );
}

/** New designs (not refinements) in a round, e.g. a design that failed its checks. */
export function generateMore(
  projectId: string,
  roundId: string,
  request: { prompt: string; variantCount: number; storyIds?: string[] }
): Promise<GenerationJob> {
  return apiFetch<GenerationJob>(
    `/projects/${projectId}/rounds/${roundId}/generation-jobs`,
    {
      method: "POST",
      data: { ...request, synthesizePersona: false, idempotencyKey: crypto.randomUUID() },
    }
  );
}

/** Retries a failed job with the same prompt and stories. */
export function retryGeneration(
  projectId: string,
  job: GenerationJob
): Promise<GenerationJob> {
  return apiFetch<GenerationJob>(
    `/projects/${projectId}/rounds/${job.roundId}/generation-jobs`,
    {
      method: "POST",
      data: {
        prompt: job.prompt ?? job.inputSnapshot?.prompt ?? "",
        variantCount: job.variantCount,
        storyIds: job.inputSnapshot?.stories?.map((s) => s.id),
        baseVariantId: job.baseVariantId ?? undefined,
        idempotencyKey: crypto.randomUUID(),
      },
    }
  );
}

/** Restoring saves the old design as a new version on top of `current`. */
export function restoreVariant(
  projectId: string,
  old: UIVariant,
  current: UIVariant
): Promise<UIVariant> {
  return apiFetch<UIVariant>(
    `/projects/${projectId}/rounds/${old.roundId}/variants`,
    {
      method: "POST",
      data: {
        name: old.name,
        label: old.label,
        html: old.html,
        storyIds: old.storyIds,
        status: "READY",
        parentVariantId: current.id,
      },
    }
  );
}

export function approveVariant(
  projectId: string,
  variantId: string
): Promise<UIVariant> {
  return apiFetch<UIVariant>(
    `/projects/${projectId}/variants/${variantId}/approve`,
    { method: "POST", data: { rationale: "Ready to test" } }
  );
}

/** One parsed server-sent event of a job stream. */
export type JobEvent =
  | { type: "status" | "completed" | "failed" | "cancelled"; data: JobSnapshot }
  | { type: "progress"; data: GenerationProgress };

export interface JobSnapshot {
  jobId: string;
  status: GenerationJobStatus;
  error: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  variantIds: string[];
  /** Server clock when this was sent (epoch ms), to correct timers. */
  serverNow?: number;
}

const FINAL_EVENTS = new Set(["completed", "failed", "cancelled"]);
const RECONNECT_MS = 3_000;

/**
 * Follows `GET .../generation-jobs/{jobId}/events`. The browser's EventSource
 * cannot send the bearer token, so the stream is read with fetch. Dropped
 * connections are resumed (the server always starts with the current state);
 * it stops after a final event or when `signal` aborts.
 */
export async function followJobEvents(
  projectId: string,
  jobId: string,
  onEvent: (event: JobEvent) => void,
  signal: AbortSignal
): Promise<void> {
  const url = `${API_URL}/projects/${projectId}/generation-jobs/${jobId}/events`;

  while (!signal.aborted) {
    let finished = false;
    try {
      const res = await fetchSse(url, signal);
      if (res.status >= 400 && res.status < 410) {
        // Bad request, still unauthorized, forbidden, not found: retrying
        // will not help. (Rate limits and server errors reconnect.)
        throw new JobStreamError(res.status);
      }
      if (!res.ok || !res.body) {
        throw new Error(`Event stream failed (${res.status})`);
      }
      await readSseStream(res.body, (event) => {
        if (typeof event.data !== "object" || event.data === null) return;
        if (FINAL_EVENTS.has(event.type)) {
          finished = true;
          // The job ended on the server: cached stories and project
          // summaries still show it running.
          clearApiCache(`/projects/${projectId}`);
        }
        onEvent(event as JobEvent);
      });
    } catch (error) {
      if (signal.aborted) return;
      if (error instanceof JobStreamError) throw error;
    }
    if (finished) return;
    await new Promise((resolve) => setTimeout(resolve, RECONNECT_MS));
  }
}

/** The job stream was refused (4xx); reconnecting will not help. */
export class JobStreamError extends Error {
  constructor(readonly status: number) {
    super(`Event stream failed (${status})`);
  }
}
