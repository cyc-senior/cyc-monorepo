import { InjectQueue } from '@nestjs/bullmq'
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { JobProgress, JobState, Queue } from 'bullmq'
import { HttpCacheService } from '../../cache/http-cache.service'

import { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { AI_TASK_QUEUE } from '../ai/ai.constants'
import {
  DESIGN_GENERATION_QUEUE,
  PROMPT_DRAFT_QUEUE,
  promptDraftJobId,
  thoughtTail,
} from '../generation/generation.constants'
import {
  LlmJobKind,
  LlmJobParamsDto,
  LlmJobStatus,
  LlmJobsQueryDto,
} from './llm-jobs-query.dto'

const PAGE_SIZE = 25
const QUEUE_TIMEOUT_MS = 2_000

interface LlmJobRecord {
  id: string
  kind: LlmJobKind
  status: LlmJobStatus
  projectId: string
  subjectId: string | null
  model: string | null
  recordedAt: Date
  startedAt: Date | null
  finishedAt: Date | null
}

type QueueState = JobState | 'unknown' | 'missing' | 'unavailable'

const entityTypes = {
  'design-generation': 'GenerationJob',
  'prompt-draft': 'PromptDraftJob',
  'story-generation': 'StoryGeneration',
  'feedback-analysis': 'FeedbackAnalysis',
} as const
const TERMINATION_MESSAGE = 'Terminated by a platform admin.'

// Postgres retains job records beyond BullMQ's retention window.
const jobRecords = Prisma.sql`
  SELECT job.id, 'design-generation' AS kind, job.status::text AS status,
    round."projectId", job."roundId" AS "subjectId", job."modelName" AS model,
    job."createdAt" AS "recordedAt", job."startedAt", job."finishedAt"
  FROM generation_jobs job
  JOIN design_rounds round ON round.id = job."roundId"
  UNION ALL
  SELECT draft.id, 'prompt-draft', draft.status::text, story."projectId",
    draft."storyId", draft."modelName", draft."createdAt", draft."startedAt", draft."finishedAt"
  FROM prompt_draft_jobs draft JOIN user_stories story ON story.id = draft."storyId"
  UNION ALL
  SELECT id, 'story-generation', status::text, "projectId", NULL,
    "modelName", "createdAt", "startedAt", "finishedAt"
  FROM story_generations
  UNION ALL
  SELECT id, 'feedback-analysis',
    CASE WHEN status IN ('READY', 'APPROVED', 'REJECTED') THEN 'SUCCEEDED' ELSE status::text END,
    "projectId", "roundId", "modelName", "createdAt", "startedAt", "finishedAt"
  FROM feedback_analyses
`

function liveProgress(value: JobProgress) {
  if (!value || typeof value !== 'object') {
    return null
  }
  const progress = value as Record<string, unknown>
  const number = (field: unknown) =>
    typeof field === 'number' && Number.isFinite(field) ? field : undefined

  // Queue payloads, results, and provider error messages can contain user data.
  return {
    stage: typeof progress.stage === 'string' ? progress.stage : undefined,
    variant: number(progress.variant),
    variants: number(progress.of),
    receivedChars: number(progress.receivedChars ?? progress.charsReceived),
    thoughtChars: number(progress.thoughtChars),
    thought: thoughtTail(
      typeof progress.thought === 'string' ? progress.thought : undefined,
    ),
  }
}

@Injectable()
export class LlmJobsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: HttpCacheService,
    @InjectQueue(DESIGN_GENERATION_QUEUE) private readonly designs: Queue,
    @InjectQueue(PROMPT_DRAFT_QUEUE) private readonly drafts: Queue,
    @InjectQueue(AI_TASK_QUEUE) private readonly ai: Queue,
  ) {}

  async list(query: LlmJobsQueryDto) {
    const { kind, status, page } = query
    const rows = await this.prisma.$queryRaw<LlmJobRecord[]>`
      SELECT * FROM (${jobRecords}) jobs
      WHERE ${kind ? Prisma.sql`kind = ${kind}` : Prisma.sql`TRUE`}
        AND ${status ? Prisma.sql`status = ${status}` : Prisma.sql`TRUE`}
      ORDER BY "recordedAt" DESC, kind, id DESC
      LIMIT ${PAGE_SIZE + 1} OFFSET ${(page - 1) * PAGE_SIZE}
    `

    return {
      jobs: await Promise.all(
        rows.slice(0, PAGE_SIZE).map(async (row) => ({
          ...row,
          ...(await this.queueDetails(row)),
        })),
      ),
      hasNextPage: rows.length > PAGE_SIZE,
    }
  }

  async terminate(
    { kind, id }: LlmJobParamsDto,
    adminId: string,
  ): Promise<void> {
    const projectId = await this.prisma.$transaction(async (tx) => {
      const [row] = await tx.$queryRaw<LlmJobRecord[]>`
        SELECT * FROM (${jobRecords}) jobs WHERE kind = ${kind} AND id = ${id}::uuid
      `
      if (!row) {
        throw new NotFoundException('LLM job not found.')
      }
      // The conditional update races safely with the worker committing its result.
      const where = {
        id,
        status: { in: ['QUEUED', 'RUNNING'] as ('QUEUED' | 'RUNNING')[] },
      }
      const data = {
        status: 'CANCELLED' as const,
        finishedAt: new Date(),
        error: TERMINATION_MESSAGE,
      }
      const updates = {
        'design-generation': () => tx.generationJob.updateMany({ where, data }),
        'story-generation': () =>
          tx.storyGeneration.updateMany({ where, data }),
        'feedback-analysis': () =>
          tx.feedbackAnalysis.updateMany({ where, data }),
        'prompt-draft': () =>
          tx.promptDraftJob.updateMany({
            where,
            data: { status: data.status, finishedAt: data.finishedAt },
          }),
      }
      if (!(await updates[kind]()).count) {
        throw new ConflictException(
          'Only queued or running jobs can be terminated.',
        )
      }
      if (kind === 'prompt-draft') {
        await tx.userStory.updateMany({
          where: { draftJobId: id },
          data: { draftStatus: 'CANCELLED', draftError: TERMINATION_MESSAGE },
        })
      }
      const entityType = entityTypes[kind]
      await tx.auditLog.create({
        data: {
          projectId: row.projectId,
          actorId: adminId,
          action: `${entityType}.terminate`,
          entityType,
          entityId: id,
          changes:
            kind === 'prompt-draft'
              ? { storyId: row.subjectId }
              : { roundId: row.subjectId },
        },
      })
      return row.projectId
    })

    // Workers abort active provider requests when they see the durable cancellation.
    // Inactive queue entries can be withdrawn immediately.
    await Promise.all([
      this.withdraw(kind, id),
      this.cache.invalidate(projectId),
    ])
  }

  private async queueDetails(row: LlmJobRecord): Promise<{
    queueState: QueueState | null
    progress: ReturnType<typeof liveProgress>
  }> {
    if (row.status !== 'QUEUED' && row.status !== 'RUNNING') {
      return { queueState: null, progress: null }
    }

    try {
      const { queue, jobId } = this.queueFor(row.kind, row.id)
      return await this.withQueueDeadline(this.readProgress(queue, jobId))
    } catch {
      return { queueState: 'unavailable', progress: null }
    }
  }

  private queueFor(kind: LlmJobKind, id: string) {
    const queue = {
      'design-generation': this.designs,
      'prompt-draft': this.drafts,
      'story-generation': this.ai,
      'feedback-analysis': this.ai,
    }[kind]
    return { queue, jobId: kind === 'prompt-draft' ? promptDraftJobId(id) : id }
  }

  private async withdraw(kind: LlmJobKind, id: string): Promise<void> {
    const { queue, jobId } = this.queueFor(kind, id)
    const remove = async () => {
      if ((await queue.client).status !== 'ready') {
        return
      }
      const job = await queue.getJob(jobId)
      if (
        job &&
        ['waiting', 'prioritized', 'delayed', 'waiting-children'].includes(
          await job.getState(),
        )
      ) {
        await job.remove()
      }
    }
    await this.withQueueDeadline(remove()).catch(() => undefined)
  }

  private async withQueueDeadline<T>(operation: Promise<T>): Promise<T> {
    let timer: NodeJS.Timeout | undefined
    try {
      return await Promise.race([
        operation,
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error('Queue timed out.')),
            QUEUE_TIMEOUT_MS,
          )
        }),
      ])
    } finally {
      clearTimeout(timer)
    }
  }

  private async readProgress(queue: Queue, id: string) {
    const client = await queue.client
    if (client.status !== 'ready') {
      return { queueState: 'unavailable' as const, progress: null }
    }
    const job = await queue.getJob(id)
    if (!job) {
      return { queueState: 'missing' as const, progress: null }
    }
    const queueState = await job.getState()

    return {
      queueState,
      progress: queueState === 'active' ? liveProgress(job.progress) : null,
    }
  }
}
