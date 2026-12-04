import { Processor, WorkerHost } from '@nestjs/bullmq'
import { Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Job, UnrecoverableError } from 'bullmq'

import { HttpCacheService } from '../../cache/http-cache.service'
import { errorText, logEvent } from '../../common/logging/log-event'
import { EnvironmentVariables } from '../../config/env.validation'
import { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { AccessService } from '../access/access.service'
import { AuditService } from '../audit/audit.service'
import { can, Permission } from '../access/permissions'
import { DesignGenerator, VariantResult } from './design-generator.service'

/** Measured wall-clock time of one design, for the generation trace. */
interface VariantTiming {
  /** When work on the design started (epoch ms). */
  startedAt: number
  /** Time spent in the model's reasoning phase, over every run. */
  thinkingMs: number
  /** From the start of the design until it was checked and done. */
  durationMs: number
}

/**
 * What the job's `outputMetadata.variants` keeps per design: its trace, and
 * the saved variant's id once it passed. A retried attempt reuses the designs
 * that already have a `variantId` instead of making them again.
 */
export interface StoredVariant {
  variant: number
  passed: boolean
  attempts: number
  thought?: string
  startedAt: number
  thinkingMs: number
  durationMs: number
  promptTokens: number
  completionTokens: number
  variantId?: string
  title?: string
  rationale?: string
  warnings?: number
  removed?: string[]
  issues?: Array<{ criterion?: string; message: string }>
}

export function summarize(
  variant: number,
  result: VariantResult,
  timing: VariantTiming,
  variantId?: string,
): StoredVariant {
  return {
    variant,
    passed: result.passed,
    attempts: result.attempts,
    thought: thoughtTail(result.thought, STORED_THOUGHT_CHARS),
    ...timing,
    promptTokens: result.usage.promptTokens,
    completionTokens: result.usage.completionTokens,
    ...(result.passed
      ? {
          variantId,
          title: result.title,
          rationale: result.rationale,
          warnings: result.report.warnings,
          removed: result.report.removed,
        }
      : { issues: 'issues' in result ? result.issues.slice(0, 20) : [] }),
  }
}

/** Designs an earlier attempt of the job saved (still in the database). */
export function savedVariants(
  metadata: unknown,
  savedIds: Set<string>,
): StoredVariant[] {
  const list = (metadata as { variants?: StoredVariant[] } | null)?.variants
  return Array.isArray(list)
    ? list.filter((v) => v.variantId && savedIds.has(v.variantId))
    : []
}
import {
  GENERATION_INPUT_FORMAT,
  GenerationInput,
  PersonaInput,
} from './design-prompts'
import {
  DESIGN_GENERATION_QUEUE,
  DesignGenerationJobData,
  GenerationProgress,
  STORED_THOUGHT_CHARS,
  thoughtTail,
} from './generation.constants'
import { GenerationQueue } from './generation-queue.service'
import { endRun, JobRun, readableError, startRun, storedRuns } from './job-runs'
import { LlmNotConfiguredError } from './llm-not-configured.error'
import { LlmClient } from './llm.client'
import { PersonaSynthesizer } from './persona-synthesizer'

export interface DesignGenerationResult {
  variantIds: string[]
  failedVariants: number
  /** The persona artifact synthesized from the prompt. */
  personaId: string | null
}

interface PersonaArtifact {
  id: string
  persona: PersonaInput
  usage: { promptTokens: number; completionTokens: number }
  thought?: string
}

/** While generating, check this often whether the job was cancelled. */
const CANCEL_POLL_MS = 1_000
/** Streamed progress is relayed at most this often. */
const PROGRESS_THROTTLE_MS = 500
const VARIANT_LABELS = 'ABCDEFGH'

/**
 * Runs design generation jobs from the `design-generation` queue: persona
 * artifact first, then high-fidelity HTML variants. The
 * database row is the source of truth for status; BullMQ provides retries
 * with backoff, stalled-job recovery and cross-process events (SSE).
 *
 * Each design is saved as soon as it passes its checks (only while the job is
 * still RUNNING), so the designer can open it while the next one is made. Its
 * id is kept in the job's output metadata, so a retried attempt reuses it
 * instead of making a duplicate.
 */
@Processor(DESIGN_GENERATION_QUEUE, { autorun: false })
export class DesignGenerationProcessor
  extends WorkerHost
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(DesignGenerationProcessor.name)
  /** The runs of the jobs this worker is running, kept in their metadata. */
  private readonly runs = new Map<string, JobRun[]>()
  private readonly restarts: number

  constructor(
    private readonly prisma: PrismaService,
    private readonly generator: DesignGenerator,
    private readonly cache: HttpCacheService,
    private readonly config: ConfigService<EnvironmentVariables, true>,
    private readonly queue: GenerationQueue,
    private readonly access: AccessService,
    private readonly personas: PersonaSynthesizer,
    private readonly audit: AuditService,
    private readonly llm: LlmClient,
  ) {
    super()
    this.restarts = config.get('DESIGN_VARIANT_RESTARTS', { infer: true })
  }

  onApplicationBootstrap(): void {
    this.worker.on('error', (error) =>
      this.logger.error(
        logEvent('generation.worker_error', { error: errorText(error) }),
      ),
    )
    if (!this.config.get('GENERATION_WORKER', { infer: true })) {
      return
    }
    this.worker.concurrency = this.config.get('GENERATION_CONCURRENCY', {
      infer: true,
    })
    this.worker
      .run()
      .catch((error: Error) =>
        this.logger.error(
          logEvent('generation.worker_stopped', { error: errorText(error) }),
        ),
      )
    this.logger.log(
      logEvent('generation.worker_started', {
        concurrency: this.worker.concurrency,
      }),
    )
    void this.recoverOrphans()
  }

  /**
   * Stops taking jobs as soon as shutdown starts (before the database and the
   * cache go away) and waits for the running ones to finish. A process killed
   * meanwhile leaves them stalled; BullMQ then hands them to another worker.
   */
  async onModuleDestroy(): Promise<void> {
    if (this.worker.isRunning()) {
      this.logger.log(logEvent('generation.worker_draining'))
      await this.worker.close()
    }
  }

  /**
   * Reconciles the database with the queue on start: an active job whose queue
   * entry is gone (e.g. Redis was flushed) is queued again; one the queue has
   * already settled without the database knowing is marked FAILED.
   */
  private async recoverOrphans(): Promise<void> {
    try {
      const jobs = await this.prisma.generationJob.findMany({
        where: { status: { in: ['QUEUED', 'RUNNING'] } },
        select: { id: true, round: { select: { projectId: true } } },
        take: 500,
      })
      for (const { id, round } of jobs) {
        const state = await this.queue.state(id)
        if (state === 'missing') {
          await this.queue.enqueue(id)
          this.logger.warn(logEvent('generation.requeued', { job: id }))
        } else if (state === 'completed' || state === 'failed') {
          await this.prisma.generationJob.updateMany({
            where: { id, status: { in: ['QUEUED', 'RUNNING'] } },
            data: {
              status: 'FAILED',
              error: 'The queue lost track of this job; generate again.',
              finishedAt: new Date(),
            },
          })
          await this.cache.invalidate(round.projectId)
          this.logger.warn(logEvent('generation.orphaned', { job: id, state }))
        }
      }
    } catch (error) {
      this.logger.error(
        logEvent('generation.recovery_failed', {
          error: (error as Error).message,
        }),
      )
    }
  }

  async process(
    job: Job<DesignGenerationJobData>,
  ): Promise<DesignGenerationResult> {
    const id = job.data.generationJobId
    const row = await this.prisma.generationJob.findUnique({
      where: { id },
      include: { round: { select: { projectId: true } } },
    })
    if (!row) {
      throw new UnrecoverableError('Generation job no longer exists.')
    }
    const { projectId } = row.round
    const input = row.inputSnapshot as unknown as GenerationInput
    if (input?.format !== GENERATION_INPUT_FORMAT) {
      // Queued before the switch to HTML generation: its snapshot cannot be used.
      await this.prisma.generationJob.updateMany({
        where: { id, status: { in: ['QUEUED', 'RUNNING'] } },
        data: {
          status: 'FAILED',
          error: 'This job was created before HTML generation; generate again.',
          finishedAt: new Date(),
        },
      })
      await this.cache.invalidate(projectId)

      return { variantIds: [], failedVariants: 0, personaId: null }
    }
    if (!(await this.requesterMayGenerate(row.requestedById, projectId))) {
      // The person who asked lost their right to generate while the job waited.
      const message = 'The requester no longer has access to generate designs.'
      await this.prisma.generationJob.updateMany({
        where: { id, status: { in: ['QUEUED', 'RUNNING'] } },
        data: { status: 'CANCELLED', error: message, finishedAt: new Date() },
      })
      await this.cache.invalidate(projectId)
      await this.audit.record({
        projectId,
        actorId: null,
        action: 'GenerationJob.cancel',
        entityType: 'GenerationJob',
        entityId: id,
        changes: { roundId: row.roundId, reason: message },
      })
      this.logger.warn(
        logEvent('generation.requester_unauthorized', { job: id }),
      )

      return { variantIds: [], failedVariants: 0, personaId: null }
    }
    // Every attempt is kept: a retry shows as a run of its own.
    const runs = startRun(storedRuns(row.outputMetadata), Date.now())
    const claimed = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.generationJob.updateMany({
        where: { id, status: { in: ['QUEUED', 'RUNNING'] } },
        data: {
          status: 'RUNNING',
          startedAt: row.startedAt ?? new Date(),
          modelName: this.llm.model,
          modelProvider: this.llm.provider,
          error: null,
          outputMetadata: {
            ...jsonObject(row.outputMetadata),
            runs,
          } as unknown as Prisma.InputJsonObject,
        },
      })
      if (updated.count && !row.startedAt) {
        await tx.auditLog.create({
          data: {
            projectId,
            action: 'GenerationJob.start',
            entityType: 'GenerationJob',
            entityId: id,
            changes: {
              roundId: row.roundId,
              refinement: row.baseVariantId !== null,
              variantCount: row.variantCount,
            },
          },
        })
      }
      return updated.count > 0
    })
    if (!claimed) {
      return { variantIds: [], failedVariants: 0, personaId: null }
    }
    this.runs.set(id, runs)
    await this.cache.invalidate(projectId)
    this.logger.log(
      logEvent('generation.started', {
        job: id,
        attempt: job.attemptsMade + 1,
        run: runs.length,
      }),
    )

    const abort = new AbortController()
    const watcher = setInterval(
      () => void this.abortIfCancelled(id, abort),
      CANCEL_POLL_MS,
    )
    try {
      await job.updateProgress({
        stage: 'started',
        of: row.variantCount,
        run: runs.length,
      } satisfies GenerationProgress)
      const artifact = input.synthesizePersona
        ? await this.personaArtifact(job, projectId, input, abort.signal)
        : null
      const personas = artifact
        ? [artifact.persona, ...input.personas]
        : input.personas
      const existing = row.baseVariantId
        ? []
        : await this.prisma.uIVariant.findMany({
            where: {
              roundId: row.roundId,
              parentVariantId: null,
              status: { not: 'ARCHIVED' },
            },
            select: { name: true, label: true },
            orderBy: { createdAt: 'asc' },
          })
      const kept = await this.prisma.uIVariant.findMany({
        where: { generationJobId: id },
        select: { id: true },
      })
      const summaries = await this.generateAll(
        job,
        { projectId, roundId: row.roundId },
        row.variantCount,
        input,
        personas,
        abort.signal,
        artifact,
        // A design added to a round must differ from the ones already in it
        // (this includes the ones an earlier attempt of this job saved).
        existing.map((v) => ({
          title: `${v.label ? `Design ${v.label}: ` : ''}${v.name}`,
          rationale: 'Already in this round.',
        })),
        savedVariants(row.outputMetadata, new Set(kept.map((v) => v.id))),
      )

      return await this.finish(id, projectId, row.roundId, summaries, artifact)
    } catch (error) {
      await this.fail(job, projectId, row.roundId, error, abort.signal.aborted)
      throw error instanceof LlmNotConfiguredError || abort.signal.aborted
        ? new UnrecoverableError((error as Error).message)
        : error
    } finally {
      clearInterval(watcher)
      this.runs.delete(id)
    }
  }

  /** A queued job runs with its requester's rights *now*, not when it was queued. */
  private async requesterMayGenerate(
    requesterId: string | null,
    projectId: string,
  ): Promise<boolean> {
    if (!requesterId) {
      return false
    }
    const access = await this.access.forProject(requesterId, projectId)

    return access !== null && can(access.role, Permission.DesignWrite)
  }

  /**
   * Persona Artifact synthesis: the designer's prompt becomes a user persona
   * of the project, saved before any design is generated (so it is kept even
   * if the designs fail) and used as the primary persona of the prompt. One
   * per job: a retry reuses the persona saved by an earlier attempt.
   */
  private async personaArtifact(
    job: Job<DesignGenerationJobData>,
    projectId: string,
    input: GenerationInput,
    signal: AbortSignal,
  ): Promise<PersonaArtifact> {
    const id = job.data.generationJobId
    const saved = await this.prisma.userPersona.findUnique({
      where: { generationJobId: id },
    })
    if (saved) {
      return {
        id: saved.id,
        persona: saved,
        usage: { promptTokens: 0, completionTokens: 0 },
      }
    }
    // Another job of this project drafted one while this job was queued:
    // reuse it so the project keeps a single AI persona.
    const drafted = await this.prisma.userPersona.findFirst({
      where: { projectId, origin: 'AI' },
      orderBy: { createdAt: 'asc' },
    })
    if (drafted) {
      this.logger.log(
        logEvent('persona.reused', { job: id, persona: drafted.id }),
      )
      return {
        id: drafted.id,
        persona: drafted,
        usage: { promptTokens: 0, completionTokens: 0 },
      }
    }
    await job.updateProgress({
      stage: 'persona',
      of: 1,
    } satisfies GenerationProgress)
    let lastSent = 0
    const { persona, usage, thought } = await this.personas.synthesize(
      input,
      signal,
      (thought) => {
        const now = Date.now()
        if (now - lastSent < PROGRESS_THROTTLE_MS) {
          return
        }
        lastSent = now
        void job
          .updateProgress({
            stage: 'persona',
            of: 1,
            thought: thoughtTail(thought),
          } satisfies GenerationProgress)
          .catch(() => undefined)
      },
    )
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const active = await tx.generationJob.updateMany({
          where: { id, status: 'RUNNING' },
          data: { status: 'RUNNING' },
        })
        if (!active.count) {
          throw new UnrecoverableError('Cancelled.')
        }
        return tx.userPersona.create({
          data: { ...persona, projectId, origin: 'AI', generationJobId: id },
          select: { id: true },
        })
      })
      await this.cache.invalidate(projectId)
      this.logger.log(
        logEvent('persona.saved', { job: id, persona: created.id }),
      )

      return { id: created.id, persona, usage, thought }
    } catch (error) {
      // A concurrent attempt saved it first (unique per job): use that one.
      if (error instanceof UnrecoverableError) {
        throw error
      }
      const raced = await this.prisma.userPersona.findUnique({
        where: { generationJobId: id },
      })
      if (raced) {
        return { id: raced.id, persona: raced, usage, thought }
      }
      throw error
    }
  }

  /**
   * Makes the designs one after another and saves each as soon as it passes.
   * Designs an earlier attempt already saved (`reused`) are kept, not made
   * again. Returns the trace of every design, in order.
   */
  private async generateAll(
    job: Job<DesignGenerationJobData>,
    where: { projectId: string; roundId: string },
    total: number,
    input: GenerationInput,
    personas: PersonaInput[],
    signal: AbortSignal,
    artifact: PersonaArtifact | null,
    existing: Array<{ title: string; rationale: string }> = [],
    reused: StoredVariant[] = [],
  ): Promise<StoredVariant[]> {
    const id = job.data.generationJobId
    const summaries: StoredVariant[] = []
    const previous: Array<{ title: string; rationale: string }> = [...existing]
    const writeMetadata = (current?: { variant: number; startedAt: number }) =>
      this.prisma.generationJob
        .updateMany({
          where: { id, status: 'RUNNING' },
          data: {
            outputMetadata: {
              ...this.personaMetadata(artifact),
              variants: summaries,
              runs: this.runs.get(id) ?? [],
              ...(current ? { current } : {}),
            } as unknown as Prisma.InputJsonObject,
          },
        })
        .catch(() => undefined)

    for (let index = 1; index <= total; index++) {
      const kept = reused.find((v) => v.variant === index)
      if (kept) {
        summaries.push(kept)
        continue
      }
      // Real timings for the trace (no estimates from text length). Stored
      // when the design starts, so every browser shows the same elapsed time.
      const variantStartedAt = Date.now()
      await writeMetadata({ variant: index, startedAt: variantStartedAt })
      await job.updateProgress({
        stage: 'thinking',
        variant: index,
        of: total,
        startedAt: variantStartedAt,
      } satisfies GenerationProgress)
      let lastSent = 0
      let lastStage: string | undefined = 'thinking'
      let thinkingSince: number | null = variantStartedAt
      let thinkingMs = 0
      // Assigned by the first run: the loop below always runs at least once.
      let result!: VariantResult
      // Every run is paid for, so tokens and attempts add up across restarts.
      const spent = { promptTokens: 0, completionTokens: 0 }
      let attempts = 0
      // Guardrail against missing designs: a design that still fails after
      // its repairs is started over (told what failed) before it is dropped.
      for (let run = 0; run <= this.restarts; run++) {
        const avoid =
          run > 0 && 'issues' in result
            ? result.issues
                .slice(0, 8)
                .map(
                  (i) =>
                    (i.criterion ? `WCAG ${i.criterion}: ` : '') + i.message,
                )
            : undefined
        if (run > 0) {
          this.logger.warn(
            logEvent('generation.variant_restart', {
              job: id,
              variant: index,
              run,
            }),
          )
        }
        result = await this.generator.generate(
          { input, personas, index, total, previous, avoid },
          {
            signal,
            progress: (progress) => {
              const now = Date.now()
              const isStageChange = progress.stage !== lastStage
              if (isStageChange) {
                if (lastStage === 'thinking' && thinkingSince !== null) {
                  thinkingMs += now - thinkingSince
                  thinkingSince = null
                }
                if (progress.stage === 'thinking') {
                  thinkingSince = now
                }
              }
              if (
                !isStageChange &&
                (progress.receivedChars !== undefined ||
                  progress.thought !== undefined) &&
                now - lastSent < PROGRESS_THROTTLE_MS
              ) {
                return
              }
              lastSent = now
              lastStage = progress.stage
              void job
                .updateProgress({
                  ...progress,
                  thought: thoughtTail(progress.thought),
                  variant: index,
                  of: total,
                  startedAt: variantStartedAt,
                } satisfies GenerationProgress)
                .catch(() => undefined)
            },
          },
        )
        spent.promptTokens += result.usage.promptTokens
        spent.completionTokens += result.usage.completionTokens
        attempts += result.attempts
        if (result.passed) {
          break
        }
      }
      result = { ...result, usage: spent, attempts }
      const finishedAt = Date.now()
      if (thinkingSince !== null) {
        thinkingMs += finishedAt - thinkingSince
      }
      const timing = {
        startedAt: variantStartedAt,
        thinkingMs,
        durationMs: finishedAt - variantStartedAt,
      }
      let variantId: string | undefined
      if (result.passed) {
        previous.push({ title: result.title, rationale: result.rationale })
        await job.updateProgress({
          stage: 'saving',
          variant: index,
          of: total,
          startedAt: variantStartedAt,
        } satisfies GenerationProgress)
        variantId = await this.saveVariant(id, where, input, result)
      }
      summaries.push(summarize(index, result, timing, variantId))
      await writeMetadata()
      if (variantId) {
        await job.updateProgress({
          stage: 'saved',
          variant: index,
          of: total,
          variantId,
        } satisfies GenerationProgress)
      }
    }

    return summaries
  }

  private personaMetadata(artifact: PersonaArtifact | null) {
    return {
      personaId: artifact?.id ?? null,
      personaThought:
        thoughtTail(artifact?.thought, STORED_THOUGHT_CHARS) ?? null,
    }
  }

  /**
   * Saves one design that passed, only while the job is still RUNNING (a
   * cancelled job saves nothing more). New designs take the round's next free
   * letter (A, B, … then the missing B when it is generated again);
   * refinements keep their base's.
   */
  private async saveVariant(
    id: string,
    { projectId, roundId }: { projectId: string; roundId: string },
    input: GenerationInput,
    result: Extract<VariantResult, { passed: true }>,
  ): Promise<string> {
    const variantId = await this.prisma.$transaction(async (tx) => {
      // Locks the job row: a cancel waits for this design to be saved (or
      // this waits for the cancel, then saves nothing).
      const running = await tx.generationJob.updateMany({
        where: { id, status: 'RUNNING' },
        data: { updatedAt: new Date() },
      })
      if (running.count === 0) {
        throw new UnrecoverableError('Cancelled.')
      }
      const job = await tx.generationJob.findUniqueOrThrow({
        where: { id },
        select: {
          baseVariantId: true,
          baseVariant: { select: { label: true } },
        },
      })
      const stories = await tx.userStory.findMany({
        where: { id: { in: input.stories.map((s) => s.id) }, projectId },
        select: { id: true },
      })
      const taken = new Set(
        (
          await tx.uIVariant.findMany({
            where: { roundId, parentVariantId: null },
            select: { label: true },
          })
        ).map((v) => v.label),
      )
      const label =
        job.baseVariant?.label ??
        [...VARIANT_LABELS].find((l) => !taken.has(l)) ??
        VARIANT_LABELS[0]
      const variant = await tx.uIVariant.create({
        data: {
          roundId,
          generationJobId: id,
          // Refinements keep their lineage; they are READY, never APPROVED.
          parentVariantId: job.baseVariantId,
          name: result.title,
          label,
          uiLibrary: input.intent.designSystem,
          html: result.html,
          accessibility: result.report as unknown as Prisma.InputJsonObject,
          status: 'READY',
          stories: { connect: stories },
        },
        select: { id: true },
      })

      return variant.id
    })
    await this.cache.invalidate(projectId)
    this.logger.log(
      logEvent('generation.variant_saved', { job: id, variant: variantId }),
    )

    return variantId
  }

  /** Ends the job: SUCCEEDED if any design was saved, else FAILED with why. */
  private async finish(
    id: string,
    projectId: string,
    roundId: string,
    summaries: StoredVariant[],
    artifact: PersonaArtifact | null,
  ): Promise<DesignGenerationResult> {
    const usage = summaries.reduce(
      (sum, v) => ({
        promptTokens: sum.promptTokens + v.promptTokens,
        completionTokens: sum.completionTokens + v.completionTokens,
      }),
      artifact?.usage ?? { promptTokens: 0, completionTokens: 0 },
    )
    const runs = this.runs.get(id) ?? []
    const metadata = {
      usage,
      ...this.personaMetadata(artifact),
      variants: summaries,
      runs,
    } as unknown as Prisma.InputJsonObject
    const variantIds = summaries.flatMap((v) =>
      v.variantId ? [v.variantId] : [],
    )
    const failed = summaries.length - variantIds.length
    if (variantIds.length === 0) {
      // Keep the per-variant issues; fail() then marks the job FAILED.
      await this.prisma.generationJob.updateMany({
        where: { id, status: 'RUNNING' },
        data: { outputMetadata: metadata },
      })
      throw new UnrecoverableError(
        `No design passed the HTML, accessibility and brand checks: ${firstIssues(summaries)}`,
      )
    }
    const done = await this.prisma.generationJob.updateMany({
      where: { id, status: 'RUNNING' },
      data: {
        status: 'SUCCEEDED',
        finishedAt: new Date(),
        outputMetadata: {
          ...metadata,
          runs: endRun(runs, Date.now()),
        } as unknown as Prisma.InputJsonObject,
      },
    })
    if (done.count === 0) {
      throw new UnrecoverableError('Cancelled.')
    }
    const refinement =
      (
        await this.prisma.generationJob.findUniqueOrThrow({
          where: { id },
          select: { baseVariantId: true },
        })
      ).baseVariantId !== null
    await this.cache.invalidate(projectId)
    // The worker runs outside any request, so the audit interceptor never sees
    // this: record it so the project's activity can link to the designs.
    await this.audit.record({
      projectId,
      actorId: null,
      action: 'GenerationJob.complete',
      entityType: 'GenerationJob',
      entityId: id,
      changes: { roundId, variantIds, refinement, failedVariants: failed },
    })
    this.logger.log(
      logEvent('generation.succeeded', {
        job: id,
        variants: variantIds.length,
        failed,
        persona: artifact?.id,
        promptTokens: usage.promptTokens,
        completionTokens: usage.completionTokens,
      }),
    )

    return {
      variantIds,
      failedVariants: failed,
      personaId: artifact?.id ?? null,
    }
  }

  /** Records a failure: final ones (no retry left) mark the job FAILED. */
  private async fail(
    job: Job<DesignGenerationJobData>,
    projectId: string,
    roundId: string,
    error: unknown,
    cancelled: boolean,
  ): Promise<void> {
    const id = job.data.generationJobId
    const message = error instanceof Error ? error.message : String(error)
    const ours =
      error instanceof UnrecoverableError ||
      error instanceof LlmNotConfiguredError
    const final =
      cancelled || ours || job.attemptsMade + 1 >= (job.opts.attempts ?? 1)
    // Provider errors can be huge (one repeated the model's output hundreds
    // of times): the job keeps a readable reason, the log the whole message.
    const shown = ours ? message : readableError(message)
    const stored = await this.prisma.generationJob
      .findUnique({ where: { id }, select: { outputMetadata: true } })
      .catch(() => null)
    const outputMetadata = {
      ...jsonObject(stored?.outputMetadata),
      runs: endRun(storedRuns(stored?.outputMetadata), Date.now(), shown),
    } as unknown as Prisma.InputJsonObject
    if (cancelled) {
      this.logger.log(logEvent('generation.cancelled', { job: id }))
    } else {
      this.logger.warn(
        logEvent('generation.failed', { job: id, final, error: message }),
      )
    }
    // Only a RUNNING job is ours to change; a cancelled one stays cancelled.
    const changed = await this.prisma.generationJob.updateMany({
      where: { id, status: 'RUNNING' },
      data: final
        ? {
            status: 'FAILED',
            error: shown,
            finishedAt: new Date(),
            outputMetadata,
          }
        : {
            status: 'QUEUED',
            error: `Retrying after: ${shown}`,
            outputMetadata,
          },
    })
    await this.cache.invalidate(projectId)
    if (final && !cancelled && changed.count > 0) {
      await this.audit.record({
        projectId,
        actorId: null,
        action: 'GenerationJob.fail',
        entityType: 'GenerationJob',
        entityId: id,
        changes: { roundId, error: message.slice(0, 500) },
      })
    }
  }

  private async abortIfCancelled(
    id: string,
    abort: AbortController,
  ): Promise<void> {
    const row = await this.prisma.generationJob
      .findUnique({ where: { id }, select: { status: true } })
      .catch(() => null)
    if (row?.status === 'CANCELLED') {
      abort.abort()
    }
  }
}

/** A stored JSON value as an object to spread (anything else: empty). */
function jsonObject(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function firstIssues(results: StoredVariant[]): string {
  return results
    .flatMap((r) => r.issues ?? [])
    .slice(0, 3)
    .map((i) => (i.criterion ? `WCAG ${i.criterion}: ` : '') + i.message)
    .join('; ')
}
