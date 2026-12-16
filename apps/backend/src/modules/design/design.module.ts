import { Module } from '@nestjs/common'

import { DesignIntentController } from './design-intent.controller'
import { DesignIntentService } from './design-intent.service'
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
    PersonasController,
    UserStoriesController,
    ScenariosController,
  ],
  providers: [
    DesignIntentService,
    PersonasService,
    UserStoriesService,
    ScenariosService,
  ],
})
export class DesignModule {}
