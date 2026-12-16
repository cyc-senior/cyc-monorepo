import { Injectable } from '@nestjs/common'

import { PrismaService } from '../../prisma/prisma.service'
import { DesignIntentService } from './design-intent.service'
import {
  DesignSystemPreviewDto,
  PreviewDesignIntentDto,
} from './dto/design-system.dto'
import { buildDesignSystemPreview } from './html/preview/design-system-preview'
import { defaultIconSet } from './html/ui-kits/brand'

/** Renders the design system preview of a saved or a draft design intent. */
@Injectable()
export class DesignIntentPreviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly intents: DesignIntentService,
  ) {}

  /** @throws NotFoundException while the intent has not been defined. */
  async saved(projectId: string): Promise<DesignSystemPreviewDto> {
    return this.render(projectId, await this.intents.get(projectId))
  }

  async draft(
    projectId: string,
    dto: PreviewDesignIntentDto,
  ): Promise<DesignSystemPreviewDto> {
    return this.render(projectId, dto)
  }

  private async render(
    projectId: string,
    intent: PreviewDesignIntentDto,
  ): Promise<DesignSystemPreviewDto> {
    const project = await this.prisma.project.findUniqueOrThrow({
      where: { id: projectId },
      select: { name: true, clientOrProduct: true, platforms: true },
    })
    const designSystem = intent.designSystem ?? 'SHADCN'
    const aaa = intent.designStandards?.some((s) => /\bAAA\b/i.test(s))

    return buildDesignSystemPreview({
      project,
      designSystem,
      colors: {
        primary: intent.primaryColor ?? null,
        secondary: intent.secondaryColor ?? null,
        accent: intent.accentColor ?? null,
        neutral: intent.neutralColor ?? null,
        success: intent.successColor ?? null,
        warning: intent.warningColor ?? null,
        error: intent.errorColor ?? null,
        info: intent.infoColor ?? null,
      },
      extraColors: intent.extraColors ?? [],
      fonts: { heading: intent.headingFont, body: intent.bodyFont },
      iconSet: intent.iconSet ?? defaultIconSet(designSystem),
      minContrast: aaa ? 7 : 4.5,
    })
  }
}
