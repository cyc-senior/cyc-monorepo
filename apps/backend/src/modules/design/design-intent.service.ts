import { Injectable, NotFoundException } from '@nestjs/common'

import { DesignIntent, Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { DesignIntentDto, PutDesignIntentDto } from './dto/design-intent.dto'
import { defaultIconSet, parseExtraColors } from './html/ui-kits/brand'

const hex = (value: string | null | undefined) =>
  value ? value.toUpperCase() : null

function toDto(intent: DesignIntent): DesignIntentDto {
  return { ...intent, extraColors: parseExtraColors(intent.extraColors) }
}

@Injectable()
export class DesignIntentService {
  constructor(private readonly prisma: PrismaService) {}

  /** @throws NotFoundException while the intent has not been defined. */
  async get(projectId: string): Promise<DesignIntentDto> {
    const intent = await this.prisma.designIntent.findUnique({
      where: { projectId },
    })
    if (!intent) {
      throw new NotFoundException(
        'The design intent of this project has not been defined yet.',
      )
    }

    return toDto(intent)
  }

  /**
   * Defines or replaces the design intent. Omitted optional fields are
   * cleared; `version` goes up on every change so generation jobs can tell
   * which intent they were made from.
   */
  async put(
    projectId: string,
    dto: PutDesignIntentDto,
  ): Promise<DesignIntentDto> {
    const data = {
      statement: dto.statement ?? null,
      designSystem: dto.designSystem,
      designStandards: dto.designStandards ?? ['WCAG 2.1 AA'],
      designGuidelines: dto.designGuidelines ?? null,
      primaryColor: dto.primaryColor.toUpperCase(),
      secondaryColor: hex(dto.secondaryColor),
      accentColor: hex(dto.accentColor),
      neutralColor: hex(dto.neutralColor),
      successColor: hex(dto.successColor),
      warningColor: hex(dto.warningColor),
      errorColor: hex(dto.errorColor),
      infoColor: hex(dto.infoColor),
      extraColors: (dto.extraColors ?? []).map((color) => ({
        name: color.name.trim(),
        hex: color.hex.toUpperCase(),
        usage: color.usage.trim(),
      })) as Prisma.InputJsonValue,
      headingFont: dto.headingFont ?? null,
      bodyFont: dto.bodyFont ?? null,
      iconSet: dto.iconSet ?? defaultIconSet(dto.designSystem),
      brandGuidelines: dto.brandGuidelines ?? null,
      toneOfVoice: dto.toneOfVoice ?? null,
    }

    return toDto(
      await this.prisma.designIntent.upsert({
        where: { projectId },
        create: { projectId, ...data },
        update: { ...data, version: { increment: 1 } },
      }),
    )
  }
}
