import { Type } from 'class-transformer'
import { IsIn, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator'

const JOB_KINDS = [
  'design-generation',
  'prompt-draft',
  'story-generation',
  'feedback-analysis',
] as const
const JOB_STATUSES = [
  'QUEUED',
  'RUNNING',
  'SUCCEEDED',
  'FAILED',
  'CANCELLED',
] as const

export type LlmJobKind = (typeof JOB_KINDS)[number]
export type LlmJobStatus = (typeof JOB_STATUSES)[number]

export class LlmJobParamsDto {
  @IsIn(JOB_KINDS)
  kind: LlmJobKind

  @IsUUID()
  id: string
}

export class LlmJobsQueryDto {
  @IsOptional()
  @IsIn(JOB_KINDS)
  kind?: LlmJobKind

  @IsOptional()
  @IsIn(JOB_STATUSES)
  status?: LlmJobStatus

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  page = 1
}
