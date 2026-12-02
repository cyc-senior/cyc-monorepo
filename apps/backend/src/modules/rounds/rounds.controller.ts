import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  MessageEvent,
  Patch,
  Post,
  Query,
  Sse,
} from '@nestjs/common'
import { ApiProduces, ApiTags } from '@nestjs/swagger'
import { Observable } from 'rxjs'

import { NoCache } from '../../cache/no-cache.decorator'
import { UuidParam } from '../../common/decorators/uuid-param.decorator'
import { ApiPaginatedResponse, Page } from '../../common/dto/pagination.dto'
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator'
import { Authorize } from '../access/authorize.decorator'
import { Permission } from '../access/permissions'
import { AuditAction, AuditEntity } from '../audit/audit.decorators'
import { CurrentUser } from '../auth/decorators/current-user.decorator'
import {
  CancelDraftPromptQueryDto,
  CreateDesignRoundDto,
  DesignRoundDto,
  DesignRoundQueryDto,
  DraftPromptQueryDto,
  UpdateDesignRoundDto,
} from './dto/design-round.dto'
import { RoundsService } from './rounds.service'

const MINUTE = 60_000

@ApiTags('design-rounds')
@AuditEntity('DesignRound')
@Controller('projects/:projectId/rounds')
export class RoundsController {
  constructor(private readonly rounds: RoundsService) {}

  /** List design rounds (latest first). */
  @Get()
  @Authorize(Permission.DesignRead)
  @ApiPaginatedResponse(DesignRoundDto)
  list(
    @UuidParam('projectId') projectId: string,
    @Query() query: DesignRoundQueryDto,
  ): Promise<Page<DesignRoundDto>> {
    return this.rounds.list(projectId, query)
  }

  /**
   * Starts (or returns existing/in-flight) background AI prompt drafting for a
   * user story.
   */
  @Post('draft-prompt')
  @Authorize(Permission.DesignWrite)
  @RateLimit({ limit: 10, windowMs: MINUTE })
  startDraftPrompt(
    @UuidParam('projectId') projectId: string,
    @Query() query: DraftPromptQueryDto,
  ) {
    return this.rounds.startDraftPrompt(
      projectId,
      query.storyId,
      query.personaId,
      query.refresh,
    )
  }

  /**
   * Stops a story's queued or running AI prompt draft.
   *
   * @throws {409} No draft is queued or running.
   */
  @Post('draft-prompt/cancel')
  @HttpCode(HttpStatus.OK)
  @Authorize(Permission.DesignWrite)
  cancelDraftPrompt(
    @UuidParam('projectId') projectId: string,
    @Query() query: CancelDraftPromptQueryDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.rounds.cancelDraftPrompt(projectId, query.storyId, userId)
  }

  /**
   * SSE endpoint to stream AI structured prompt drafting for a user story.
   *
   * @remarks Re-attaches to an existing background BullMQ job if one is
   *   already running, so refreshing does not abort or duplicate drafting.
   */
  @Sse('draft-prompt/events')
  @Authorize(Permission.DesignWrite)
  @RateLimit({ limit: 10, windowMs: MINUTE })
  @NoCache()
  @ApiProduces('text/event-stream')
  draftPrompt(
    @UuidParam('projectId') projectId: string,
    @Query() query: DraftPromptQueryDto,
  ): Observable<MessageEvent> {
    return this.rounds.streamDraftPrompt(
      projectId,
      query.storyId,
      query.personaId,
      query.refresh,
    )
  }

  /**
   * Start the next design round.
   *
   * @remarks The round number is assigned by the server.
   */
  @Post()
  @Authorize(Permission.DesignWrite)
  create(
    @UuidParam('projectId') projectId: string,
    @Body() dto: CreateDesignRoundDto,
  ): Promise<DesignRoundDto> {
    return this.rounds.create(projectId, dto)
  }

  /** Get a design round. */
  @Get(':roundId')
  @Authorize(Permission.DesignRead)
  get(
    @UuidParam('projectId') projectId: string,
    @UuidParam('roundId') roundId: string,
  ): Promise<DesignRoundDto> {
    return this.rounds.get(projectId, roundId)
  }

  /**
   * Update a design round (title, parent, status).
   *
   * @remarks An approved round is frozen and can only be archived. Status
   * APPROVED can only be set through the approve endpoint.
   * @throws {409} The round is approved (frozen; it can only be archived).
   */
  @Patch(':roundId')
  @Authorize(Permission.DesignWrite)
  update(
    @UuidParam('projectId') projectId: string,
    @UuidParam('roundId') roundId: string,
    @Body() dto: UpdateDesignRoundDto,
  ): Promise<DesignRoundDto> {
    return this.rounds.update(projectId, roundId, dto)
  }

  /**
   * Approve a design round.
   *
   * @remarks Records the caller as approver and freezes the round. Not
   * repeatable.
   * @throws {409} Already approved or archived.
   */
  @Post(':roundId/approve')
  @HttpCode(HttpStatus.OK)
  @Authorize(Permission.DesignApprove)
  @AuditAction('approve')
  approve(
    @UuidParam('projectId') projectId: string,
    @UuidParam('roundId') roundId: string,
    @CurrentUser('id') userId: string,
  ): Promise<DesignRoundDto> {
    return this.rounds.approve(projectId, roundId, userId)
  }

  /**
   * Delete a design round and everything produced in it.
   *
   * @remarks Not allowed for an approved round or the last remaining round of
   * the project.
   * @throws {409} Approved round, or the last round.
   */
  @Delete(':roundId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Authorize(Permission.DesignWrite)
  remove(
    @UuidParam('projectId') projectId: string,
    @UuidParam('roundId') roundId: string,
  ): Promise<void> {
    return this.rounds.remove(projectId, roundId)
  }
}
