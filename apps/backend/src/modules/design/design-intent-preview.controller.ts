import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'

import { UuidParam } from '../../common/decorators/uuid-param.decorator'
import { Authorize } from '../access/authorize.decorator'
import { Permission } from '../access/permissions'
import { DesignIntentPreviewService } from './design-intent-preview.service'
import {
  DesignSystemPreviewDto,
  PreviewDesignIntentDto,
} from './dto/design-system.dto'

// Not audited: the POST only renders a preview and is called while typing.
@ApiTags('design-intent')
@Controller('projects/:projectId/design-intent/preview')
export class DesignIntentPreviewController {
  constructor(private readonly previews: DesignIntentPreviewService) {}

  /**
   * Preview the saved design intent as a page of UI kit components, with the
   * project's colors, fonts and icon set. No LLM involved.
   *
   * @throws {404} The design intent is not defined yet.
   */
  @Get()
  @Authorize(Permission.DesignRead)
  saved(
    @UuidParam('projectId') projectId: string,
  ): Promise<DesignSystemPreviewDto> {
    return this.previews.saved(projectId)
  }

  /** Preview a design intent that has not been saved. Nothing is stored. */
  @Post()
  @HttpCode(HttpStatus.OK)
  @Authorize(Permission.DesignRead)
  draft(
    @UuidParam('projectId') projectId: string,
    @Body() dto: PreviewDesignIntentDto,
  ): Promise<DesignSystemPreviewDto> {
    return this.previews.draft(projectId, dto)
  }
}
