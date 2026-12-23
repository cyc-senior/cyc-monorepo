import { CacheTTL } from '@nestjs/cache-manager'
import { Controller, Get, Header } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'

import { IconSet } from '../../generated/prisma/client'
import { ApiAuthenticated } from '../auth/decorators/api-authenticated.decorator'
import { FontFamilyDto, IconSetDto } from './dto/design-system.dto'
import { FONT_FAMILIES } from './html/fonts/fonts'
import { ICON_CONCEPTS, ICON_SETS } from './html/icons/icon-sets'
import { iconSvg } from './html/icons/resolve-icons'

const DAY_SECONDS = 24 * 60 * 60
const SAMPLES = 8

let iconSets: IconSetDto[] | null = null

/** What a design intent can choose from: fonts and icon sets. */
@ApiTags('design-system')
@ApiAuthenticated()
@Controller('design-system')
export class DesignSystemController {
  /** The Google Fonts families a design intent can use. */
  @Get('fonts')
  @CacheTTL(DAY_SECONDS * 1000)
  @Header('Cache-Control', `private, max-age=${DAY_SECONDS}`)
  fonts(): FontFamilyDto[] {
    return FONT_FAMILIES as FontFamilyDto[]
  }

  /** The icon sets a design intent can use, each with a few sample icons. */
  @Get('icon-sets')
  @CacheTTL(DAY_SECONDS * 1000)
  @Header('Cache-Control', `private, max-age=${DAY_SECONDS}`)
  iconSets(): IconSetDto[] {
    iconSets ??= (Object.keys(ICON_SETS) as IconSet[]).map((id) => ({
      id,
      label: ICON_SETS[id].label,
      samples: ICON_CONCEPTS.slice(0, SAMPLES).map((concept) => {
        const name = ICON_SETS[id].icons[concept]

        return {
          name,
          svg: iconSvg(id, name, 'width="24" height="24" aria-hidden="true"')!,
        }
      }),
    }))

    return iconSets
  }
}
