import { Injectable } from '@nestjs/common'

import { PrismaService } from '../../prisma/prisma.service'
import {
  DesignSystemPreviewDto,
  PreviewDesignIntentDto,
} from './dto/design-system.dto'
import { buildDesignSystemPreview } from './html/preview/design-system-preview'
import { defaultIconSet } from './html/ui-kits/brand'

/** Renders the design system preview of a design intent being edited. */
@Injectable()
export class DesignIntentPreviewService {
  constructor(private readonly prisma: PrismaService) {}

  async draft(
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
