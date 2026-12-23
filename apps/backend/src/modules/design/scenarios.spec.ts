import { BadRequestException, ValidationPipe } from '@nestjs/common'

import { PrismaService } from '../../prisma/prisma.service'
import { DesignIntentService } from './design-intent.service'
import { PutDesignIntentDto } from './dto/design-intent.dto'
import { CreateScenarioDto, UpdateScenarioDto } from './dto/scenario.dto'
import { ScenarioStep, scenarioStepsError } from './scenario-steps'
import { ScenariosService } from './scenarios.service'

const step = (keyword: ScenarioStep['keyword'], text = 'something') => ({
  keyword,
  text,
})

describe('scenarioStepsError', () => {
  it.each([
    [[step('GIVEN'), step('WHEN'), step('THEN')]],
    [[step('WHEN'), step('THEN')]],
    [[step('GIVEN'), step('AND'), step('WHEN'), step('AND'), step('THEN')]],
    [[step('WHEN'), step('THEN'), step('WHEN'), step('THEN')]],
  ])('accepts %j', (steps) => {
    expect(scenarioStepsError(steps)).toBeNull()
  })

  it.each([
    [[step('AND'), step('WHEN'), step('THEN')], 'first step'],
    [[step('GIVEN'), step('THEN')], 'When'],
    [[step('GIVEN'), step('WHEN')], 'Then'],
    [[step('THEN'), step('WHEN')], 'after a When'],
    [[step('WHEN', '   '), step('THEN')], 'Step 1 needs text'],
    [[step('WHEN'), step('THEN', 'x'.repeat(501))], 'longer than 500'],
    [
      [step('WHEN'), ...Array.from({ length: 30 }, () => step('THEN'))],
      'at most 30',
    ],
  ])('rejects %j', (steps, message) => {
    expect(scenarioStepsError(steps)).toContain(message)
  })
})

describe('scenario and intent DTOs', () => {
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  })
  const validate = <T>(metatype: new () => T, value: unknown) =>
    pipe.transform(value, { type: 'body', metatype }) as Promise<T>
  const steps = [
    { keyword: 'WHEN', text: ' I pay ' },
    { keyword: 'THEN', text: 'I see a receipt' },
  ]

  it('trims names and step text', async () => {
    const dto = await validate(CreateScenarioDto, { name: ' Pays ', steps })

    expect(dto.name).toBe('Pays')
    expect(dto.steps[0].text).toBe('I pay')
  })

  it.each([
    [{ name: '', steps }],
    [{ name: 'x'.repeat(201), steps }],
    [{ name: 'Pays', steps: [] }],
    [{ name: 'Pays', steps: [{ keyword: 'BUT', text: 'x' }] }],
    [{ name: 'Pays', steps: [{ keyword: 'WHEN', text: '  ' }] }],
  ])('rejects scenario %j', async (body) => {
    await expect(validate(CreateScenarioDto, body)).rejects.toThrow(
      BadRequestException,
    )
  })

  it('accepts a partial update but not a null name', async () => {
    await expect(
      validate(UpdateScenarioDto, { name: 'Renamed' }),
    ).resolves.toEqual({ name: 'Renamed' })
    await expect(validate(UpdateScenarioDto, { name: null })).rejects.toThrow(
      BadRequestException,
    )
  })

  const intent = { designSystem: 'SHADCN', primaryColor: '#1A73E8' }

  it('needs only a primary color', async () => {
    await expect(validate(PutDesignIntentDto, intent)).resolves.toMatchObject(
      intent,
    )
    await expect(
      validate(PutDesignIntentDto, { designSystem: 'SHADCN' }),
    ).rejects.toThrow(BadRequestException)
  })

  it.each([
    [{ secondaryColor: 'blue' }],
    [{ headingFont: 'Comic Sans MS' }],
    [{ iconSet: 'FONT_AWESOME' }],
    [{ extraColors: [{ name: 'Gold', hex: '#C9A227' }] }],
    [
      {
        extraColors: Array.from({ length: 7 }, () => ({
          name: 'Gold',
          hex: '#C9A227',
          usage: 'Badges',
        })),
      },
    ],
  ])('rejects intent fields %j', async (fields) => {
    await expect(
      validate(PutDesignIntentDto, { ...intent, ...fields }),
    ).rejects.toThrow(BadRequestException)
  })

  it('accepts fonts from the list, an icon set and extra colors', async () => {
    await expect(
      validate(PutDesignIntentDto, {
        ...intent,
        secondaryColor: null,
        headingFont: 'Prompt',
        bodyFont: 'Sarabun',
        iconSet: 'TABLER',
        extraColors: [{ name: 'Gold', hex: '#C9A227', usage: 'Badges' }],
      }),
    ).resolves.toMatchObject({ bodyFont: 'Sarabun' })
  })
})

describe('DesignIntentService', () => {
  const upsert = jest.fn()
  const service = new DesignIntentService({
    designIntent: { upsert },
  } as unknown as PrismaService)

  beforeEach(() => {
    upsert.mockReset()
    upsert.mockResolvedValue({ id: 'i-1', extraColors: [] })
  })

  it('stores empty optional fields as null and picks the icon set of the design system', async () => {
    await service.put('p-1', { designSystem: 'MUI', primaryColor: '#1a73e8' })

    expect(upsert.mock.calls[0][0].create).toMatchObject({
      primaryColor: '#1A73E8',
      secondaryColor: null,
      accentColor: null,
      neutralColor: null,
      errorColor: null,
      extraColors: [],
      headingFont: null,
      bodyFont: null,
      iconSet: 'MATERIAL_SYMBOLS',
    })
  })

  it('keeps a chosen icon set and upper-cases extra colors', async () => {
    await service.put('p-1', {
      designSystem: 'MUI',
      primaryColor: '#1a73e8',
      iconSet: 'PHOSPHOR',
      extraColors: [{ name: 'Gold', hex: '#c9a227', usage: 'Badges' }],
    })

    expect(upsert.mock.calls[0][0].update).toMatchObject({
      iconSet: 'PHOSPHOR',
      extraColors: [{ name: 'Gold', hex: '#C9A227', usage: 'Badges' }],
    })
  })
})

describe('ScenariosService', () => {
  const row = {
    id: 'sc-1',
    storyId: 's-1',
    name: 'Pays',
    position: 0,
    steps: [step('WHEN'), step('THEN')],
  }
  const prisma = {
    userStory: { findFirstOrThrow: jest.fn() },
    scenario: {
      aggregate: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      findMany: jest.fn(),
      findFirstOrThrow: jest.fn(),
    },
    $transaction: jest.fn((ops: unknown[]) => Promise.all(ops)),
  }
  const service = new ScenariosService(prisma as unknown as PrismaService)

  beforeEach(() => {
    jest.clearAllMocks()
    prisma.userStory.findFirstOrThrow.mockResolvedValue({ id: 's-1' })
    prisma.scenario.findFirstOrThrow.mockResolvedValue({ id: 'sc-1' })
    prisma.scenario.findMany.mockResolvedValue([row])
    prisma.scenario.create.mockResolvedValue(row)
    prisma.scenario.update.mockResolvedValue(row)
  })

  it('only reads scenarios of a feature in the project that is not deleted', async () => {
    await service.list('p-1', 's-1')

    expect(prisma.userStory.findFirstOrThrow).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 's-1', projectId: 'p-1', deletedAt: null },
      }),
    )
  })

  it('adds a scenario after the last one', async () => {
    prisma.scenario.aggregate.mockResolvedValue({ _max: { position: 4 } })

    await service.create('p-1', 's-1', {
      name: 'Pays',
      steps: [step('WHEN'), step('THEN')],
    })

    expect(prisma.scenario.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ storyId: 's-1', position: 5 }),
    })
  })

  it('refuses steps that do not form a scenario', async () => {
    await expect(
      service.create('p-1', 's-1', { name: 'Pays', steps: [step('WHEN')] }),
    ).rejects.toThrow('Then')
    await expect(
      service.update('p-1', 's-1', 'sc-1', {
        steps: [step('THEN'), step('WHEN')],
      }),
    ).rejects.toThrow('after a When')
    expect(prisma.scenario.create).not.toHaveBeenCalled()
    expect(prisma.scenario.update).not.toHaveBeenCalled()
  })

  it('looks a scenario up through its feature and project before changing it', async () => {
    await service.remove('p-1', 's-1', 'sc-1')

    expect(prisma.scenario.findFirstOrThrow).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'sc-1',
          storyId: 's-1',
          story: { projectId: 'p-1', deletedAt: null },
        },
      }),
    )
    expect(prisma.scenario.delete).toHaveBeenCalledWith({
      where: { id: 'sc-1' },
    })
  })

  it('reorders by the given ids', async () => {
    prisma.scenario.findMany.mockResolvedValueOnce([
      { id: 'sc-1' },
      { id: 'sc-2' },
    ])

    await service.reorder('p-1', 's-1', ['sc-2', 'sc-1'])

    expect(prisma.scenario.update.mock.calls).toEqual([
      [{ where: { id: 'sc-2' }, data: { position: 0 } }],
      [{ where: { id: 'sc-1' }, data: { position: 1 } }],
    ])
  })

  it('refuses an order that is not exactly the feature’s scenarios', async () => {
    prisma.scenario.findMany.mockResolvedValue([{ id: 'sc-1' }, { id: 'sc-2' }])

    await expect(service.reorder('p-1', 's-1', ['sc-1'])).rejects.toThrow(
      BadRequestException,
    )
    await expect(
      service.reorder('p-1', 's-1', ['sc-1', 'sc-3']),
    ).rejects.toThrow(BadRequestException)
    expect(prisma.scenario.update).not.toHaveBeenCalled()
  })
})
