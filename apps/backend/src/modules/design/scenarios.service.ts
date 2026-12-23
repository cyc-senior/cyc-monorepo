import { BadRequestException, Injectable } from '@nestjs/common'

import { Prisma, Scenario } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import {
  CreateScenarioDto,
  ScenarioDto,
  UpdateScenarioDto,
} from './dto/scenario.dto'
import { parseSteps, ScenarioStep, scenarioStepsError } from './scenario-steps'

export function toScenarioDto(scenario: Scenario): ScenarioDto {
  return { ...scenario, steps: parseSteps(scenario.steps) }
}

function validSteps(steps: ScenarioStep[]): Prisma.InputJsonValue {
  const error = scenarioStepsError(steps)
  if (error) {
    throw new BadRequestException(error)
  }

  return steps.map(({ keyword, text }) => ({ keyword, text: text.trim() }))
}

/** The Gherkin acceptance scenarios of a feature (a user story). */
@Injectable()
export class ScenariosService {
  constructor(private readonly prisma: PrismaService) {}

  async list(projectId: string, storyId: string): Promise<ScenarioDto[]> {
    await this.requireStory(projectId, storyId)

    return this.ordered(storyId)
  }

  /** Adds a scenario after the feature's last one. */
  async create(
    projectId: string,
    storyId: string,
    dto: CreateScenarioDto,
  ): Promise<ScenarioDto> {
    const steps = validSteps(dto.steps)
    await this.requireStory(projectId, storyId)
    const last = await this.prisma.scenario.aggregate({
      where: { storyId },
      _max: { position: true },
    })

    return toScenarioDto(
      await this.prisma.scenario.create({
        data: {
          storyId,
          name: dto.name,
          steps,
          position: (last._max.position ?? -1) + 1,
        },
      }),
    )
  }

  async update(
    projectId: string,
    storyId: string,
    id: string,
    dto: UpdateScenarioDto,
  ): Promise<ScenarioDto> {
    const steps = dto.steps === undefined ? undefined : validSteps(dto.steps)
    await this.requireScenario(projectId, storyId, id)

    return toScenarioDto(
      await this.prisma.scenario.update({
        where: { id },
        data: { name: dto.name, steps },
      }),
    )
  }

  async remove(projectId: string, storyId: string, id: string): Promise<void> {
    await this.requireScenario(projectId, storyId, id)
    await this.prisma.scenario.delete({ where: { id } })
  }

  /**
   * @throws BadRequestException unless `ids` are exactly the feature's
   *   scenarios (someone else may have added or deleted one meanwhile).
   */
  async reorder(
    projectId: string,
    storyId: string,
    ids: string[],
  ): Promise<ScenarioDto[]> {
    await this.requireStory(projectId, storyId)
    const current = await this.prisma.scenario.findMany({
      where: { storyId },
      select: { id: true },
    })
    const known = new Set(current.map((scenario) => scenario.id))
    if (ids.length !== known.size || !ids.every((id) => known.has(id))) {
      throw new BadRequestException(
        'ids must list every scenario of this feature exactly once.',
      )
    }
    await this.prisma.$transaction(
      ids.map((id, position) =>
        this.prisma.scenario.update({ where: { id }, data: { position } }),
      ),
    )

    return this.ordered(storyId)
  }

  private async ordered(storyId: string): Promise<ScenarioDto[]> {
    const scenarios = await this.prisma.scenario.findMany({
      where: { storyId },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    })

    return scenarios.map(toScenarioDto)
  }

  /** The feature must be of this project and not deleted (else 404). */
  private async requireStory(projectId: string, id: string): Promise<void> {
    await this.prisma.userStory.findFirstOrThrow({
      where: { id, projectId, deletedAt: null },
      select: { id: true },
    })
  }

  private async requireScenario(
    projectId: string,
    storyId: string,
    id: string,
  ): Promise<void> {
    await this.prisma.scenario.findFirstOrThrow({
      where: { id, storyId, story: { projectId, deletedAt: null } },
      select: { id: true },
    })
  }
}
