import { ApiProperty, PartialType } from '@nestjs/swagger'
import { Transform, Type } from 'class-transformer'
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator'

import { StepKeyword } from '../../../generated/prisma/client'
import { MAX_STEP_TEXT, MAX_STEPS, ScenarioStep } from '../scenario-steps'

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value

export class ScenarioStepDto implements ScenarioStep {
  @ApiProperty({ enum: StepKeyword, enumName: 'StepKeyword' })
  @IsEnum(StepKeyword)
  keyword: StepKeyword

  /** @example 'the cart has two items' */
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_STEP_TEXT)
  text: string
}

export class CreateScenarioDto {
  /** @example 'Pay with a saved card' */
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string

  /**
   * The Gherkin steps, in order: the first is not AND, there is at least one
   * WHEN and one THEN, and every THEN comes after a WHEN.
   */
  @ApiProperty({ type: () => [ScenarioStepDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_STEPS)
  @ValidateNested({ each: true })
  @Type(() => ScenarioStepDto)
  steps: ScenarioStepDto[]
}

// `null` is not "leave unchanged": it must fail validation, not reach Prisma.
export class UpdateScenarioDto extends PartialType(CreateScenarioDto, {
  skipNullProperties: false,
}) {}

export class ReorderScenariosDto {
  /** Every scenario of the feature, in the new order. */
  @ApiProperty({ type: [String], format: 'uuid' })
  @IsArray()
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  ids: string[]
}

export class ScenarioDto {
  @ApiProperty({ format: 'uuid' })
  id: string

  @ApiProperty({ format: 'uuid' })
  storyId: string

  name: string

  /** Zero-based order within the feature. */
  position: number

  @ApiProperty({ type: () => [ScenarioStepDto] })
  steps: ScenarioStepDto[]

  createdAt: Date

  updatedAt: Date
}
