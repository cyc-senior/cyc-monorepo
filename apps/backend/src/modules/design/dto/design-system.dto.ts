import { ApiProperty, PartialType } from '@nestjs/swagger'

import { IconSet } from '../../../generated/prisma/client'
import { PutDesignIntentDto } from './design-intent.dto'

/** A design intent that is still being edited: every field is optional. */
export class PreviewDesignIntentDto extends PartialType(PutDesignIntentDto) {}

export class ColorTokenDto {
  /** A role (`primary`, `secondary`, `error`, …) or `extra` for another brand color. */
  role: string

  label: string

  /** @example '#1A73E8' */
  hex: string

  /** The text color used on top of it. */
  foreground: string

  /** WCAG contrast ratio of `foreground` on `hex`. */
  contrast: number

  aa: boolean

  aaa: boolean

  /** The role was left empty: this is the design system's own color. */
  isDefault: boolean
}

export class DesignSystemPreviewDto {
  /** A script-free HTML document. Render it in a sandboxed iframe (`srcdoc`). */
  html: string

  @ApiProperty({ type: () => [ColorTokenDto] })
  tokens: ColorTokenDto[]
}

export class FontFamilyDto {
  family: string

  /** sans, serif, display, handwriting or mono */
  category: string

  @ApiProperty({ type: [Number] })
  weights: number[]

  subsets: string[]
}

export class IconSampleDto {
  name: string

  /** A standalone `<svg>` drawn with `currentColor`. */
  svg: string
}

export class IconSetDto {
  @ApiProperty({ enum: IconSet, enumName: 'IconSet' })
  id: IconSet

  label: string

  @ApiProperty({ type: () => [IconSampleDto] })
  samples: IconSampleDto[]
}
