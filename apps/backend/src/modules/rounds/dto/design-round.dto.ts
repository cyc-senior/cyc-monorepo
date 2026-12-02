import {
  ApiProperty,
  ApiPropertyOptional,
  OmitType,
  PartialType,
  PickType,
} from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator'

import { PaginationQueryDto } from '../../../common/dto/pagination.dto'
import { DesignRoundStatus } from '../../../generated/prisma/client'

export class CreateDesignRoundDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  title?: string | null

  /** Earlier round of the same project this one iterates on. */
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  parentRoundId?: string | null

  /** The user story of the project this round designs. */
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  storyId?: string | null
}

/** Query of `GET .../rounds/draft-prompt/events`. */
export class DraftPromptQueryDto {
  /** The user story of the project to draft the prompt for. */
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  storyId: string

  /** A persona of the project to draft for (default: the first one). */
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  personaId?: string

  /** Bypass any saved draft prompt and re-draft with AI. */
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  refresh?: boolean
}

/** Query of `POST .../rounds/draft-prompt/cancel`. */
export class CancelDraftPromptQueryDto extends PickType(DraftPromptQueryDto, [
  'storyId',
] as const) {}

export class UpdateDesignRoundDto extends PartialType(
  OmitType(CreateDesignRoundDto, ['storyId'] as const),
) {
  /** Cannot be set to APPROVED (use the approve endpoint). */
  @ApiPropertyOptional({
    enum: DesignRoundStatus,
    enumName: 'DesignRoundStatus',
  })
  @IsOptional()
  @IsEnum(DesignRoundStatus)
  status?: DesignRoundStatus
}

export class DesignRoundQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: DesignRoundStatus,
    enumName: 'DesignRoundStatus',
  })
  @IsOptional()
  @IsEnum(DesignRoundStatus)
  status?: DesignRoundStatus
}

export class DesignRoundDto {
  @ApiProperty({ format: 'uuid' })
  id: string

  @ApiProperty({ format: 'uuid' })
  projectId: string

  /** Sequential within the project, from 1. */
  roundNumber: number

  title: string | null

  @ApiProperty({ format: 'uuid' })
  parentRoundId: string | null

  /** The user story this round designs. */
  @ApiProperty({ format: 'uuid' })
  storyId: string | null

  @ApiProperty({ enum: DesignRoundStatus, enumName: 'DesignRoundStatus' })
  status: DesignRoundStatus

  @ApiProperty({ format: 'uuid' })
  approvedById: string | null

  approvedAt: Date | null

  createdAt: Date

  updatedAt: Date
}
