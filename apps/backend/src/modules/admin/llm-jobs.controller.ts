import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common'
import { ApiForbiddenResponse, ApiTags } from '@nestjs/swagger'

import { NoCache } from '../../cache/no-cache.decorator'
import { ApiAuthenticated } from '../auth/decorators/api-authenticated.decorator'
import { LlmJobsQueryDto } from './llm-jobs-query.dto'
import { LlmJobsService } from './llm-jobs.service'
import { PlatformAdminGuard } from './platform-admin.guard'

@ApiTags('admin')
@ApiAuthenticated()
@ApiForbiddenResponse({
  description: 'Platform administrator access required.',
})
@UseGuards(PlatformAdminGuard)
@NoCache()
@Controller('admin/llm-jobs')
export class LlmJobsController {
  constructor(private readonly jobs: LlmJobsService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@Query() query: LlmJobsQueryDto) {
    return this.jobs.list(query)
  }
}
