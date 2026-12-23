import { Processor, WorkerHost } from '@nestjs/bullmq'
import { Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Job, UnrecoverableError } from 'bullmq'

import { errorText, logEvent } from '../../common/logging/log-event'
import { EnvironmentVariables } from '../../config/env.validation'
import { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import {
  PROMPT_DRAFT_QUEUE,
  PromptDraftJobData,
  PromptDraftProgress,
  thoughtTail,
} from './generation.constants'
import { LlmNotConfiguredError } from './llm-not-configured.error'
import { PromptDrafter } from './prompt-drafter'

const PROGRESS_THROTTLE_MS = 400
const CANCEL_POLL_MS = 1_000

/**
 * Runs structured prompt drafting jobs from the `prompt-draft` queue so
 * refreshing or closing the browser does not cancel an in-flight draft.
 */
@Processor(PROMPT_DRAFT_QUEUE, { autorun: false })
export class PromptDraftProcessor
  extends WorkerHost
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(PromptDraftProcessor.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly drafter: PromptDrafter,
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {
    super()
  }

  onApplicationBootstrap(): void {
    this.worker.on('error', (error) =>
      this.logger.error(
        logEvent('prompt_draft.worker_error', { error: errorText(error) }),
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
          logEvent('prompt_draft.worker_stopped', { error: errorText(error) }),
        ),
      )
  }

  async onModuleDestroy(): Promise<void> {
    if (this.worker.isRunning()) {
      await this.worker.close()
    }
  }

  async process(job: Job<PromptDraftJobData>): Promise<void> {
    const { projectId, storyId, personaId } = job.data
    const runId = job.data.runId ?? storyId
    const claimed = await this.prisma.$transaction(async (tx) => {
      const run = await tx.promptDraftJob.findUnique({
        where: { id: runId, storyId, story: { projectId, draftJobId: runId } },
        select: { startedAt: true },
      })
      if (!run) {
        return false
      }
      const updated = await tx.promptDraftJob.updateMany({
        where: { id: runId, status: { in: ['QUEUED', 'RUNNING'] } },
        data: {
          status: 'RUNNING',
          modelName: this.drafter.model,
          startedAt: run.startedAt ?? new Date(),
        },
      })
      if (!updated.count) {
        return false
      }
      await tx.userStory.updateMany({
        where: { id: storyId, draftJobId: runId },
        data: { draftStatus: 'RUNNING', draftError: null },
      })
      if (!run.startedAt) {
        await tx.auditLog.create({
          data: {
            projectId,
            action: 'PromptDraftJob.start',
            entityType: 'PromptDraftJob',
            entityId: runId,
            changes: { storyId },
          },
        })
      }
      return true
    })
    if (!claimed) {
      return
    }

    const abort = new AbortController()
    const watcher = setInterval(() => {
      void this.prisma.promptDraftJob
        .findUnique({ where: { id: runId }, select: { status: true } })
        .then((run) => {
          if (!run || run.status === 'CANCELLED') {
            abort.abort()
          }
        })
        .catch(() => undefined)
    }, CANCEL_POLL_MS)

    try {
      const [story, intent, persona] = await Promise.all([
        this.prisma.userStory.findFirst({
          where: { id: storyId, projectId, deletedAt: null },
          include: {
            scenarios: {
              orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
            },
          },
        }),
        this.prisma.designIntent.findFirst({
          where: { projectId },
          orderBy: { version: 'desc' },
        }),
        personaId
          ? this.prisma.userPersona.findFirst({
              where: { id: personaId, projectId },
            })
          : this.prisma.userPersona.findFirst({
              where: { projectId },
              orderBy: { createdAt: 'asc' },
            }),
      ])

      if (!story) {
        throw new UnrecoverableError('User story not found.')
      }

      const reportProgress = (progress: PromptDraftProgress) => {
        void job.updateProgress(progress).catch(() => undefined)
      }

      reportProgress({
        status: 'Drafting your prompt with AI...',
        stage: 'drafting',
      })

      let lastSent = 0
      const throttled = (progress: PromptDraftProgress) => {
        const now = Date.now()
        if (now - lastSent < PROGRESS_THROTTLE_MS) {
          return
        }
        lastSent = now
        reportProgress(progress)
      }

      let lastThought = ''
      let thoughtStartedAt = 0
      let thoughtDurationSeconds: number | undefined

      const parsed = await this.drafter.draft(
        { story, intent, persona },
        {
          signal: abort.signal,
          onThought: (thought) => {
            if (!thoughtStartedAt) {
              thoughtStartedAt = Date.now()
            }
            lastThought = thought
            throttled({
              status: 'Reasoning about prompt strategy...',
              stage: 'llm_streaming',
              thought: thoughtTail(thought),
              thoughtChars: thought.length,
            })
          },
          onDelta: (charsReceived) => {
            if (thoughtStartedAt && thoughtDurationSeconds === undefined) {
              thoughtDurationSeconds = Math.max(
                1,
                Math.round((Date.now() - thoughtStartedAt) / 1000),
              )
            }
            throttled({
              status: 'Drafting your prompt with AI...',
              stage: 'llm_streaming',
              charsReceived,
              ...(lastThought ? { thoughtChars: lastThought.length } : {}),
              ...(thoughtDurationSeconds === undefined
                ? {}
                : { thoughtDurationSeconds }),
            })
          },
        },
      )

      if (thoughtStartedAt && thoughtDurationSeconds === undefined) {
        thoughtDurationSeconds = Math.max(
          1,
          Math.round((Date.now() - thoughtStartedAt) / 1000),
        )
      }

      const savedDraft = {
        ...parsed,
        ...(persona?.id ? { personaId: persona.id } : {}),
        ...(lastThought ? { thoughtChars: lastThought.length } : {}),
        ...(thoughtDurationSeconds === undefined
          ? {}
          : { thoughtDurationSeconds }),
      }

      const saved = await this.settle(
        runId,
        projectId,
        storyId,
        'SUCCEEDED',
        null,
        savedDraft as Prisma.InputJsonValue,
      )
      if (!saved) {
        throw new UnrecoverableError('Prompt drafting was cancelled.')
      }
      this.logger.log(logEvent('prompt_draft.succeeded', { story: storyId }))
    } catch (err: unknown) {
      const message = errorText(err)
      if (abort.signal.aborted) {
        throw new UnrecoverableError('Prompt drafting was cancelled.')
      }
      const permanent =
        err instanceof LlmNotConfiguredError ||
        err instanceof UnrecoverableError
      const final =
        permanent || job.attemptsMade + 1 >= (job.opts.attempts ?? 1)
      const changed = await this.settle(
        runId,
        projectId,
        storyId,
        final ? 'FAILED' : 'QUEUED',
        message,
      )
      if (permanent || !changed) {
        throw new UnrecoverableError(message)
      }
      throw err
    } finally {
      clearInterval(watcher)
    }
  }

  private async settle(
    runId: string,
    projectId: string,
    storyId: string,
    status: 'SUCCEEDED' | 'FAILED' | 'QUEUED',
    error: string | null,
    prompt?: Prisma.InputJsonValue,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.promptDraftJob.updateMany({
        where: { id: runId, status: 'RUNNING' },
        data: { status, finishedAt: status === 'QUEUED' ? null : new Date() },
      })
      if (!updated.count) {
        return false
      }
      await tx.userStory.updateMany({
        where: { id: storyId, draftJobId: runId },
        data: { draftStatus: status, draftError: error, draftPrompt: prompt },
      })
      if (status !== 'QUEUED') {
        await tx.auditLog.create({
          data: {
            projectId,
            action:
              status === 'SUCCEEDED'
                ? 'PromptDraftJob.complete'
                : 'PromptDraftJob.fail',
            entityType: 'PromptDraftJob',
            entityId: runId,
            changes: { storyId },
          },
        })
      }
      return true
    })
  }
}
