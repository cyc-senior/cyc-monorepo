import { getQueueToken } from '@nestjs/bullmq'
import { Module } from '@nestjs/common'
import { Subject } from 'rxjs'
import { filter } from 'rxjs/operators'

import {
  GenerationEvents,
  GenerationSignal,
} from './../src/modules/generation/generation-events.service'
import { GenerationQueue } from './../src/modules/generation/generation-queue.service'
import { LlmClient } from './../src/modules/generation/llm.client'
import {
  DESIGN_GENERATION_QUEUE,
  PROMPT_DRAFT_QUEUE,
} from '../src/modules/generation/generation.constants'

const queueTokens = [DESIGN_GENERATION_QUEUE, PROMPT_DRAFT_QUEUE].map(
  getQueueToken,
)

/** In-memory stand-ins for the BullMQ-backed generation module (no Redis). */
export const fakeGeneration = {
  signals: new Subject<GenerationSignal>(),
  queue: { enqueue: jest.fn(), withdraw: jest.fn() },
  llm: { configured: true, model: 'test-model', provider: 'llm.test' },
}

@Module({
  providers: [
    ...queueTokens.map((provide) => ({
      provide,
      useValue: { getJob: jest.fn() },
    })),
    { provide: GenerationQueue, useValue: fakeGeneration.queue },
    {
      provide: GenerationEvents,
      useValue: {
        forJob: (jobId: string) =>
          fakeGeneration.signals.pipe(filter((s) => s.jobId === jobId)),
      },
    },
    { provide: LlmClient, useValue: fakeGeneration.llm },
  ],
  exports: [GenerationQueue, GenerationEvents, LlmClient, ...queueTokens],
})
export class FakeGenerationModule {}
