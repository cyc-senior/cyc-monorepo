import { InjectQueue } from '@nestjs/bullmq'
import { Injectable, Logger } from '@nestjs/common'
import { Queue } from 'bullmq'

import { errorText, logEvent } from '../../common/logging/log-event'
import {
  PROMPT_DRAFT_JOB_OPTIONS,
  PROMPT_DRAFT_QUEUE,
  PromptDraftJobData,
  promptDraftJobId,
  PromptDraftProgress,
} from './generation.constants'

const ENQUEUE_TIMEOUT_MS = 5_000

/** Producer side of the `prompt-draft` queue. */
@Injectable()
export class PromptDraftQueue {
  private readonly logger = new Logger(PromptDraftQueue.name)

  constructor(
    @InjectQueue(PROMPT_DRAFT_QUEUE)
    private readonly queue: Queue<PromptDraftJobData>,
  ) {
    queue.on('error', (error) =>
      this.logger.warn(
        logEvent('queue.error', { queue: queue.name, error: errorText(error) }),
      ),
    )
  }

  async enqueue(data: PromptDraftJobData & { runId: string }): Promise<void> {
    const jobId = promptDraftJobId(data.runId)

    let timer: NodeJS.Timeout | undefined
    try {
      await Promise.race([
        this.queue.add('draft', data, { ...PROMPT_DRAFT_JOB_OPTIONS, jobId }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error('The prompt-draft queue is unavailable.')),
            ENQUEUE_TIMEOUT_MS,
          )
        }),
      ])
    } finally {
      clearTimeout(timer)
    }
    this.logger.log(logEvent('prompt_draft.queued', { story: data.storyId }))
  }

  /** The queue's view of a draft: a BullMQ job state, or `missing`. */
  async state(runId: string): Promise<string> {
    const job = await this.queue.getJob(promptDraftJobId(runId))

    return job ? job.getState() : 'missing'
  }

  /**
   * Takes a draft that has not started off the queue. A running one is left
   * alone: its worker notices the cancellation and stops.
   */
  async withdraw(runId: string): Promise<void> {
    const job = await this.queue.getJob(promptDraftJobId(runId))
    if (job && ((await job.isWaiting()) || (await job.isDelayed()))) {
      await job.remove().catch(() => undefined)
    }
  }

  /** Latest progress reported by an active prompt-draft job in Redis, if any. */
  async latestProgress(runId: string): Promise<PromptDraftProgress | null> {
    const job = await this.queue
      .getJob(promptDraftJobId(runId))
      .catch(() => undefined)
    if (!job) {
      return null
    }
    const progress = job.progress
    if (progress && typeof progress === 'object') {
      return progress as PromptDraftProgress
    }
    return null
  }
}
