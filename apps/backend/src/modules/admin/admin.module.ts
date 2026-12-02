import { Module } from '@nestjs/common'

import { AiModule } from '../ai/ai.module'
import { GenerationModule } from '../generation/generation.module'
import { LlmJobsController } from './llm-jobs.controller'
import { LlmJobsService } from './llm-jobs.service'
import { PlatformAdminGuard } from './platform-admin.guard'

@Module({
  imports: [GenerationModule, AiModule],
  controllers: [LlmJobsController],
  providers: [LlmJobsService, PlatformAdminGuard],
})
export class AdminModule {}
