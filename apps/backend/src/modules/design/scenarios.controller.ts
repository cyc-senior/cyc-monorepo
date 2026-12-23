import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Put,
} from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'

import { UuidParam } from '../../common/decorators/uuid-param.decorator'
import { Authorize } from '../access/authorize.decorator'
import { Permission } from '../access/permissions'
import { AuditEntity } from '../audit/audit.decorators'
import {
  CreateScenarioDto,
  ReorderScenariosDto,
  ScenarioDto,
  UpdateScenarioDto,
} from './dto/scenario.dto'
import { ScenariosService } from './scenarios.service'

@ApiTags('scenarios')
@AuditEntity('Scenario')
@Controller('projects/:projectId/user-stories/:storyId/scenarios')
export class ScenariosController {
  constructor(private readonly service: ScenariosService) {}

  /** List the Gherkin scenarios of a feature, in order. */
  @Get()
  @Authorize(Permission.DesignRead)
  list(
    @UuidParam('projectId') projectId: string,
    @UuidParam('storyId') storyId: string,
  ): Promise<ScenarioDto[]> {
    return this.service.list(projectId, storyId)
  }

  /** Add a scenario to a feature. */
  @Post()
  @Authorize(Permission.DesignWrite)
  create(
    @UuidParam('projectId') projectId: string,
    @UuidParam('storyId') storyId: string,
    @Body() dto: CreateScenarioDto,
  ): Promise<ScenarioDto> {
    return this.service.create(projectId, storyId, dto)
  }

  /** Reorder the scenarios of a feature. */
  @Put('order')
  @Authorize(Permission.DesignWrite)
  reorder(
    @UuidParam('projectId') projectId: string,
    @UuidParam('storyId') storyId: string,
    @Body() dto: ReorderScenariosDto,
  ): Promise<ScenarioDto[]> {
    return this.service.reorder(projectId, storyId, dto.ids)
  }

  /** Update a scenario's name or steps. */
  @Patch(':id')
  @Authorize(Permission.DesignWrite)
  update(
    @UuidParam('projectId') projectId: string,
    @UuidParam('storyId') storyId: string,
    @UuidParam('id') id: string,
    @Body() dto: UpdateScenarioDto,
  ): Promise<ScenarioDto> {
    return this.service.update(projectId, storyId, id, dto)
  }

  /** Delete a scenario. */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Authorize(Permission.DesignWrite)
  remove(
    @UuidParam('projectId') projectId: string,
    @UuidParam('storyId') storyId: string,
    @UuidParam('id') id: string,
  ): Promise<void> {
    return this.service.remove(projectId, storyId, id)
  }
}
