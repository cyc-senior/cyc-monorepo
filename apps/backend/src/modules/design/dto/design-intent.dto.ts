import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator'

import { JsonOutput } from '../../../common/decorators/json-field.decorator'
import { IconSet, Prisma, UiLibrary } from '../../../generated/prisma/client'
import { FONT_FAMILY_NAMES } from '../html/fonts/fonts'

const HEX = /^#[0-9A-Fa-f]{6}$/
const HEX_MESSAGE = 'must be a hex color like #1A73E8'
const FONT_MESSAGE = 'must be one of the families of GET /design-system/fonts'

/** A brand color outside the standard roles. */
export class ExtraColorDto {
  /** @example 'Gold tier' */
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name: string

  /** @example '#C9A227' */
  @Matches(HEX, { message: `hex ${HEX_MESSAGE}` })
  hex: string

  /**
   * Where the color is used.
   * @example 'Badges of gold-tier members'
   */
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  usage: string
}

/**
 * The project's design intent: reusable context for every design the LLM
 * generates. Personas are managed separately (`/projects/{id}/personas`).
 */
export class PutDesignIntentDto {
  /**
   * What the design must achieve.
   * @example 'Let returning customers check out in under a minute.'
   */
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  statement?: string

  /** Design system the HTML follows. */
  @ApiProperty({ enum: UiLibrary, enumName: 'UiLibrary' })
  @IsEnum(UiLibrary)
  designSystem: UiLibrary

  /**
   * Standards the design must meet.
   * @example ['WCAG 2.1 AA']
   */
  @ApiPropertyOptional({ type: [String], default: ['WCAG 2.1 AA'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @MaxLength(80, { each: true })
  designStandards?: string[]

  /** Further design-system and standards guidance (spacing, density, components to prefer, ...). */
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  designGuidelines?: string

  /**
   * Brand & CI: primary color (main actions, links, focus).
   * @example '#1A73E8'
   */
  @Matches(HEX, { message: `primaryColor ${HEX_MESSAGE}` })
  primaryColor: string

  /**
   * Brand & CI: secondary color (secondary actions). Empty = the design system's default.
   * @example '#0F172A'
   */
  @IsOptional()
  @Matches(HEX, { message: `secondaryColor ${HEX_MESSAGE}` })
  secondaryColor?: string | null

  /**
   * Brand & CI: accent color (highlights, badges, chips). Empty = the design system's default.
   * @example '#F59E0B'
   */
  @IsOptional()
  @Matches(HEX, { message: `accentColor ${HEX_MESSAGE}` })
  accentColor?: string | null

  /**
   * Tints text, borders and quiet surfaces. Empty = the design system's greys.
   * @example '#64748B'
   */
  @IsOptional()
  @Matches(HEX, { message: `neutralColor ${HEX_MESSAGE}` })
  neutralColor?: string | null

  /** Success messages and states. Empty = the design system's default. */
  @IsOptional()
  @Matches(HEX, { message: `successColor ${HEX_MESSAGE}` })
  successColor?: string | null

  /** Warnings. Empty = the design system's default. */
  @IsOptional()
  @Matches(HEX, { message: `warningColor ${HEX_MESSAGE}` })
  warningColor?: string | null

  /** Errors and destructive actions. Empty = the design system's default. */
  @IsOptional()
  @Matches(HEX, { message: `errorColor ${HEX_MESSAGE}` })
  errorColor?: string | null

  /** Informational messages. Empty = the design system's default. */
  @IsOptional()
  @Matches(HEX, { message: `infoColor ${HEX_MESSAGE}` })
  infoColor?: string | null

  /** Other brand colors, each with a name and what it is used for. */
  @ApiPropertyOptional({ type: () => [ExtraColorDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(6)
  @ValidateNested({ each: true })
  @Type(() => ExtraColorDto)
  extraColors?: ExtraColorDto[]

  /**
   * Google Fonts family for headings. Empty = the design system's font.
   * @example 'Prompt'
   */
  @IsOptional()
  @IsIn(FONT_FAMILY_NAMES, { message: `headingFont ${FONT_MESSAGE}` })
  headingFont?: string | null

  /**
   * Google Fonts family for body text. Empty = the design system's font.
   * @example 'Sarabun'
   */
  @IsOptional()
  @IsIn(FONT_FAMILY_NAMES, { message: `bodyFont ${FONT_MESSAGE}` })
  bodyFont?: string | null

  /** Icon set of the designs. Omitted = the one that goes with the design system. */
  @ApiPropertyOptional({ enum: IconSet, enumName: 'IconSet' })
  @IsOptional()
  @IsEnum(IconSet)
  iconSet?: IconSet

  /** Brand & CI notes: logo usage, typography, imagery, do's and don'ts. */
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  brandGuidelines?: string

  /**
   * How the copy should sound; the LLM writes all text in this voice.
   * @example 'Warm, plain-spoken, confident; no jargon.'
   */
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  toneOfVoice?: string
}

export class DesignIntentDto {
  @ApiProperty({ format: 'uuid' })
  id: string

  @ApiProperty({ format: 'uuid' })
  projectId: string

  statement: string | null

  @ApiProperty({ enum: UiLibrary, enumName: 'UiLibrary' })
  designSystem: UiLibrary

  designStandards: string[]

  designGuidelines: string | null

  primaryColor: string | null

  secondaryColor: string | null

  accentColor: string | null

  neutralColor: string | null

  successColor: string | null

  warningColor: string | null

  errorColor: string | null

  infoColor: string | null

  @ApiProperty({ type: () => [ExtraColorDto] })
  extraColors: ExtraColorDto[]

  headingFont: string | null

  bodyFont: string | null

  @ApiProperty({ enum: IconSet, enumName: 'IconSet' })
  iconSet: IconSet

  brandGuidelines: string | null

  toneOfVoice: string | null

  @JsonOutput(
    'Free-form brief of the earlier model, kept read-only after the migration.',
  )
  legacyBrief: Prisma.JsonValue

  /** Starts at 1; incremented on every change. Generation jobs keep a snapshot. */
  version: number

  createdAt: Date

  updatedAt: Date
}
