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
  /** Time spent in the model's reasoning phase, over every run. */
  thinkingMs: number
  /** From the start of the design until it was checked and done. */
  durationMs: number
}

type TimedVariantResult = VariantResult & { timing: VariantTiming }

/** Trace fields stored per design in the job's output metadata. */
function traceFields(r: TimedVariantResult) {
  return {
    thinkingMs: r.timing.thinkingMs,
    durationMs: r.timing.durationMs,
    completionTokens: r.usage.completionTokens,
  }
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
 * Variants are written in one transaction at the end, so a retried attempt
 * never duplicates them, and only if the job was not cancelled meanwhile.
 */
@Processor(DESIGN_GENERATION_QUEUE, { autorun: false })
export class DesignGenerationProcessor
  extends WorkerHost
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(DesignGenerationProcessor.name)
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
    const claimed = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.generationJob.updateMany({
        where: { id, status: { in: ['QUEUED', 'RUNNING'] } },
        data: {
          status: 'RUNNING',
          startedAt: row.startedAt ?? new Date(),
          modelName: this.llm.model,
          modelProvider: this.llm.provider,
          error: null,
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
    await this.cache.invalidate(projectId)
    this.logger.log(
      logEvent('generation.started', {
        job: id,
        attempt: job.attemptsMade + 1,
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
      const results = await this.generateAll(
        job,
        row.variantCount,
        input,
        personas,
        abort.signal,
        // A design added to a round must differ from the ones already in it.
        existing.map((v) => ({
          title: `${v.label ? `Design ${v.label}: ` : ''}${v.name}`,
          rationale: 'Already in this round.',
        })),
      )
      await job.updateProgress({
        stage: 'saving',
        of: row.variantCount,
      } satisfies GenerationProgress)

      return await this.save(
        id,
        projectId,
        row.roundId,
        input,
        results,
        artifact,
      )
    } catch (error) {
      await this.fail(job, projectId, row.roundId, error, abort.signal.aborted)
      throw error instanceof LlmNotConfiguredError || abort.signal.aborted
        ? new UnrecoverableError((error as Error).message)
        : error
    } finally {
      clearInterval(watcher)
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

  private async generateAll(
    job: Job<DesignGenerationJobData>,
    total: number,
    input: GenerationInput,
    personas: PersonaInput[],
    signal: AbortSignal,
    existing: Array<{ title: string; rationale: string }> = [],
  ): Promise<TimedVariantResult[]> {
    const results: TimedVariantResult[] = []
    const previous: Array<{ title: string; rationale: string }> = [...existing]

    for (let index = 1; index <= total; index++) {
      await job.updateProgress({
        stage: 'thinking',
        variant: index,
        of: total,
      } satisfies GenerationProgress)
      let lastSent = 0
      let lastStage: string | undefined = 'thinking'
      // Real timings for the trace (no estimates from text length).
      const variantStartedAt = Date.now()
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
              job: job.data.generationJobId,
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
                if (progress.stage === 'thinking') thinkingSince = now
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
      if (thinkingSince !== null) thinkingMs += finishedAt - thinkingSince
      results.push({
        ...result,
        timing: { thinkingMs, durationMs: finishedAt - variantStartedAt },
      })
      if (result.passed) {
        previous.push({ title: result.title, rationale: result.rationale })
      }
      const currentSummaries = results.map((r, i) => ({
        variant: i + 1,
        passed: r.passed,
        attempts: r.attempts,
        thought: thoughtTail(r.thought, STORED_THOUGHT_CHARS),
        ...traceFields(r),
        ...(r.passed
          ? {
              title: r.title,
              rationale: r.rationale,
              warnings: r.report.warnings,
              removed: r.report.removed,
            }
          : {}),
      }))
      await this.prisma.generationJob
        .update({
          where: { id: job.data.generationJobId },
          data: {
            outputMetadata: {
              variants: currentSummaries,
            } as Prisma.InputJsonObject,
          },
        })
        .catch(() => undefined)
    }

    return results
  }

  private async save(
    id: string,
    projectId: string,
    roundId: string,
    input: GenerationInput,
    results: TimedVariantResult[],
    artifact: PersonaArtifact | null,
  ): Promise<DesignGenerationResult> {
    const usage = results.reduce(
      (sum, r) => ({
        promptTokens: sum.promptTokens + r.usage.promptTokens,
        completionTokens: sum.completionTokens + r.usage.completionTokens,
      }),
      artifact?.usage ?? { promptTokens: 0, completionTokens: 0 },
    )
    const summary = results.map((r, i) => ({
      variant: i + 1,
      passed: r.passed,
      attempts: r.attempts,
      thought: thoughtTail(r.thought, STORED_THOUGHT_CHARS),
      ...traceFields(r),
      ...('issues' in r
        ? { issues: r.issues.slice(0, 20) }
        : {
            title: r.title,
            rationale: r.rationale,
            warnings: r.report.warnings,
            removed: r.report.removed,
          }),
    }))
    const metadata = {
      usage,
      personaId: artifact?.id ?? null,
      personaThought:
        thoughtTail(artifact?.thought, STORED_THOUGHT_CHARS) ?? null,
      variants: summary,
    } as Prisma.InputJsonObject
    const passed = results.filter(
      (r): r is Extract<VariantResult, { passed: true }> & { timing: VariantTiming } =>
        r.passed,
    )
    if (passed.length === 0) {
      // Keep the per-variant issues; fail() then marks the job FAILED.
      await this.prisma.generationJob.updateMany({
        where: { id, status: 'RUNNING' },
        data: { outputMetadata: metadata },
      })
      throw new UnrecoverableError(
        `No design passed the HTML, accessibility and brand checks: ${firstIssues(results)}`,
      )
    }

    let refinement = false
    const variantIds = await this.prisma.$transaction(async (tx) => {
      const done = await tx.generationJob.updateMany({
        where: { id, status: 'RUNNING' },
        data: {
          status: 'SUCCEEDED',
          finishedAt: new Date(),
          outputMetadata: metadata,
        },
      })
      if (done.count === 0) {
        throw new UnrecoverableError('Cancelled.')
      }
      const job = await tx.generationJob.findUniqueOrThrow({
        where: { id },
        select: {
          baseVariantId: true,
          baseVariant: { select: { label: true } },
        },
      })
      refinement = job.baseVariantId !== null
      const existing = await tx.userStory.findMany({
        where: { id: { in: input.stories.map((s) => s.id) }, projectId },
        select: { id: true },
      })
      // New designs take the round's next free letters (A, B, … then the
      // missing B when it is generated again); refinements keep their base's.
      const taken = new Set(
        (
          await tx.uIVariant.findMany({
            where: { roundId, parentVariantId: null },
            select: { label: true },
          })
        ).map((v) => v.label),
      )
      const freeLabels = [...VARIANT_LABELS].filter((l) => !taken.has(l))
      const ids: string[] = []
      for (const [i, result] of passed.entries()) {
        const variant = await tx.uIVariant.create({
          data: {
            roundId,
            generationJobId: id,
            // Refinements keep their lineage; they are READY, never APPROVED.
            parentVariantId: job.baseVariantId,
            name: result.title,
            // A refinement is a new version of its base, so it keeps its label.
            label: job.baseVariant?.label ?? freeLabels[i] ?? VARIANT_LABELS[i],
            uiLibrary: input.intent.designSystem,
            html: result.html,
            accessibility: result.report as unknown as Prisma.InputJsonObject,
            status: 'READY',
            stories: { connect: existing },
          },
          select: { id: true },
        })
        ids.push(variant.id)
      }

      return ids
    })
    await this.cache.invalidate(projectId)
    // The worker runs outside any request, so the audit interceptor never sees
    // this: record it so the project's activity can link to the designs.
    await this.audit.record({
      projectId,
      actorId: null,
      action: 'GenerationJob.complete',
      entityType: 'GenerationJob',
      entityId: id,
      changes: {
        roundId,
        variantIds,
        refinement,
        failedVariants: results.length - passed.length,
      },
    })
    this.logger.log(
      logEvent('generation.succeeded', {
        job: id,
        variants: variantIds.length,
        failed: results.length - passed.length,
        persona: artifact?.id,
        promptTokens: usage.promptTokens,
        completionTokens: usage.completionTokens,
      }),
    )

    return {
      variantIds,
      failedVariants: results.length - passed.length,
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
    const final =
      cancelled ||
      error instanceof UnrecoverableError ||
      error instanceof LlmNotConfiguredError ||
      job.attemptsMade + 1 >= (job.opts.attempts ?? 1)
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
        ? { status: 'FAILED', error: message, finishedAt: new Date() }
        : { status: 'QUEUED', error: `Retrying after: ${message}` },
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

function firstIssues(results: VariantResult[]): string {
  return results
    .flatMap((r) => ('issues' in r ? r.issues : []))
    .slice(0, 3)
    .map((i) => (i.criterion ? `WCAG ${i.criterion}: ` : '') + i.message)
    .join('; ')
}
