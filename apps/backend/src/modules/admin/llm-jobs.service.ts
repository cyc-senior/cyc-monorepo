import { InjectQueue } from '@nestjs/bullmq'
import { Injectable } from '@nestjs/common'
import { JobProgress, JobState, Queue } from 'bullmq'

import { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { AI_TASK_QUEUE } from '../ai/ai.constants'
import {
  DESIGN_GENERATION_QUEUE,
  PROMPT_DRAFT_QUEUE,
  promptDraftJobId,
  thoughtTail,
} from '../generation/generation.constants'
import { LlmJobKind, LlmJobStatus, LlmJobsQueryDto } from './llm-jobs-query.dto'

const PAGE_SIZE = 25
const QUEUE_TIMEOUT_MS = 2_000

interface LlmJobRecord {
  id: string
  kind: LlmJobKind
  status: LlmJobStatus
  projectId: string
  model: string | null
  recordedAt: Date
  startedAt: Date | null
  finishedAt: Date | null
}

type QueueState = JobState | 'unknown' | 'missing' | 'unavailable'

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
    @InjectQueue(DESIGN_GENERATION_QUEUE) private readonly designs: Queue,
    @InjectQueue(PROMPT_DRAFT_QUEUE) private readonly drafts: Queue,
    @InjectQueue(AI_TASK_QUEUE) private readonly ai: Queue,
  ) {}

  async list(query: LlmJobsQueryDto) {
    const { kind, status, page } = query
    // Postgres retains lifecycle records after BullMQ expires the queue entries.
    // Prompt drafts keep one record on the story, so its latest update is the
    // recorded time. A human review cannot turn a completed analysis into a failed AI run.
    const rows = await this.prisma.$queryRaw<LlmJobRecord[]>`
      SELECT * FROM (
        SELECT job.id, 'design-generation' AS kind, job.status::text AS status,
          round."projectId", job."modelName" AS model, job."createdAt" AS "recordedAt",
          job."startedAt", job."finishedAt"
        FROM generation_jobs job
        JOIN design_rounds round ON round.id = job."roundId"
        UNION ALL
        SELECT id, 'prompt-draft', "draftStatus"::text, "projectId", NULL,
          "updatedAt", NULL, NULL
        FROM user_stories WHERE "draftStatus" <> 'IDLE'
        UNION ALL
        SELECT id, 'story-generation', status::text, "projectId", "modelName",
          "createdAt", "startedAt", "finishedAt"
        FROM story_generations
        UNION ALL
        SELECT id, 'feedback-analysis',
          CASE WHEN status IN ('READY', 'APPROVED', 'REJECTED') THEN 'SUCCEEDED'
            ELSE status::text END,
          "projectId", "modelName", "createdAt", "startedAt", "finishedAt"
        FROM feedback_analyses
      ) jobs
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

  private async queueDetails(row: LlmJobRecord): Promise<{
    queueState: QueueState | null
    progress: ReturnType<typeof liveProgress>
  }> {
    if (row.status !== 'QUEUED' && row.status !== 'RUNNING') {
      return { queueState: null, progress: null }
    }

    const queue = {
      'design-generation': this.designs,
      'prompt-draft': this.drafts,
      'story-generation': this.ai,
      'feedback-analysis': this.ai,
    }[row.kind]
    const jobId =
      row.kind === 'prompt-draft' ? promptDraftJobId(row.id) : row.id

    let timer: NodeJS.Timeout | undefined
    try {
      return await Promise.race([
        this.readProgress(queue, jobId),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error('Queue timed out.')),
            QUEUE_TIMEOUT_MS,
          )
        }),
      ])
    } catch {
      return { queueState: 'unavailable', progress: null }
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
