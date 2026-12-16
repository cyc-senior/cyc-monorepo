import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common'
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
   * Preview a design intent, saved or not, as a page of UI kit components with
   * its colors, fonts and icon set. No LLM involved, and nothing is stored.
   */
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
