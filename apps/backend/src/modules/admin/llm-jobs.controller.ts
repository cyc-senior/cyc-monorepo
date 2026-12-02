import {
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common'
import { ApiForbiddenResponse, ApiTags } from '@nestjs/swagger'

import { NoCache } from '../../cache/no-cache.decorator'
import { ApiAuthenticated } from '../auth/decorators/api-authenticated.decorator'
import { CurrentUser } from '../auth/decorators/current-user.decorator'
import { LlmJobParamsDto, LlmJobsQueryDto } from './llm-jobs-query.dto'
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

  @Post(':kind/:id/terminate')
  @HttpCode(HttpStatus.NO_CONTENT)
  terminate(@Param() job: LlmJobParamsDto, @CurrentUser('id') adminId: string) {
    return this.jobs.terminate(job, adminId)
  }
}
