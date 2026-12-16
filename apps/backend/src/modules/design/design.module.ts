import { Module } from '@nestjs/common'

import { DesignIntentController } from './design-intent.controller'
import { DesignIntentPreviewController } from './design-intent-preview.controller'
import { DesignIntentPreviewService } from './design-intent-preview.service'
import { DesignIntentService } from './design-intent.service'
import { DesignSystemController } from './design-system.controller'
import { PersonasController } from './personas.controller'
import { PersonasService } from './personas.service'
import { ScenariosController } from './scenarios.controller'
import { ScenariosService } from './scenarios.service'
import { UserStoriesController } from './user-stories.controller'
import { UserStoriesService } from './user-stories.service'

/** Design inputs: the design intent, user personas and user stories. */
@Module({
  controllers: [
    DesignIntentController,
    DesignIntentPreviewController,
    DesignSystemController,
    PersonasController,
    UserStoriesController,
    ScenariosController,
  ],
  providers: [
    DesignIntentService,
    DesignIntentPreviewService,
    PersonasService,
    UserStoriesService,
    ScenariosService,
  ],
})
export class DesignModule {}
