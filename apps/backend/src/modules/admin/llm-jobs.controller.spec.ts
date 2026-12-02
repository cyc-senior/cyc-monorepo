import { getQueueToken } from '@nestjs/bullmq'
import { INestApplication, ValidationPipe } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { APP_GUARD } from '@nestjs/core'
import { JwtModule, JwtService } from '@nestjs/jwt'
import { Test } from '@nestjs/testing'
import request from 'supertest'

import { PrismaService } from '../../prisma/prisma.service'
import { AI_TASK_QUEUE } from '../ai/ai.constants'
import { API_AUDIENCE, JWT_ISSUER } from '../auth/auth.constants'
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard'
import { JwtStrategy } from '../auth/strategies/jwt.strategy'
import {
  DESIGN_GENERATION_QUEUE,
  LIVE_THOUGHT_CHARS,
  PROMPT_DRAFT_QUEUE,
} from '../generation/generation.constants'
import { LlmJobsController } from './llm-jobs.controller'
import { LlmJobsService } from './llm-jobs.service'
import { PlatformAdminGuard } from './platform-admin.guard'

const PATH = '/admin/llm-jobs'
const ID = '6b1c3f0e-2a43-4a6e-9a43-0c1c4f1d9a11'
const secret = 'observer-tests-only-secret'

describe('LLM job observer', () => {
  const prisma = { user: { findUnique: jest.fn() }, $queryRaw: jest.fn() }
  const drafts = {
    client: Promise.resolve({ status: 'ready' }),
    getJob: jest.fn(),
  }
  let app: INestApplication
  let bearer: { Authorization: string }

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [
        JwtModule.register({
          secret,
          signOptions: { issuer: JWT_ISSUER, audience: API_AUDIENCE },
        }),
      ],
      controllers: [LlmJobsController],
      providers: [
        JwtStrategy,
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        PlatformAdminGuard,
        LlmJobsService,
        { provide: ConfigService, useValue: { get: () => secret } },
        { provide: PrismaService, useValue: prisma },
        { provide: getQueueToken(DESIGN_GENERATION_QUEUE), useValue: {} },
        { provide: getQueueToken(PROMPT_DRAFT_QUEUE), useValue: drafts },
        { provide: getQueueToken(AI_TASK_QUEUE), useValue: {} },
      ],
    }).compile()

    app = module.createNestApplication()
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }))
    await app.init()
    const token = await app.get(JwtService).signAsync({
      sub: ID,
      email: 'observer@example.com',
    })
    bearer = { Authorization: `Bearer ${token}` }
  })

  afterAll(async () => {
    await app.close()
  })

  beforeEach(() => {
    jest.resetAllMocks()
  })

  it('requires a bearer token', async () => {
    await request(app.getHttpServer()).get(PATH).expect(401)
    expect(prisma.$queryRaw).not.toHaveBeenCalled()
  })

  it('rejects a workspace admin without the platform role', async () => {
    prisma.user.findUnique.mockResolvedValue({
      isPlatformAdmin: false,
      workspaceMemberships: [{ role: 'ADMIN' }],
    })

    await request(app.getHttpServer()).get(PATH).set(bearer).expect(403)
    expect(prisma.$queryRaw).not.toHaveBeenCalled()
  })

  it('rechecks platform access on every request and prevents caching', async () => {
    prisma.user.findUnique.mockResolvedValueOnce({ isPlatformAdmin: true })
    prisma.$queryRaw.mockResolvedValue([])

    await request(app.getHttpServer())
      .get(PATH)
      .set(bearer)
      .expect(200, { jobs: [], hasNextPage: false })
      .expect('Cache-Control', 'private, no-store')

    prisma.user.findUnique.mockResolvedValueOnce({ isPlatformAdmin: false })
    await request(app.getHttpServer()).get(PATH).set(bearer).expect(403)
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1)
  })

  it.each(['?kind=other', '?status=IDLE', '?page=0', '?page=1.5'])(
    'rejects invalid filters %s',
    async (query) => {
      prisma.user.findUnique.mockResolvedValue({ isPlatformAdmin: true })

      await request(app.getHttpServer())
        .get(PATH + query)
        .set(bearer)
        .expect(400)
      expect(prisma.$queryRaw).not.toHaveBeenCalled()
    },
  )

  it('returns bounded progress from the active draft and preserves history after queue cleanup', async () => {
    prisma.user.findUnique.mockResolvedValue({ isPlatformAdmin: true })
    prisma.$queryRaw.mockResolvedValue([
      { id: ID, kind: 'prompt-draft', status: 'RUNNING' },
      { id: 'finished', kind: 'design-generation', status: 'CANCELLED' },
    ])
    drafts.getJob.mockResolvedValue({
      getState: async () => 'active',
      data: { inputSnapshot: 'private input' },
      progress: {
        stage: 'llm_streaming',
        charsReceived: 10,
        thought: 'x'.repeat(LIVE_THOUGHT_CHARS + 1),
        message: 'internal message',
      },
    })

    const res = await request(app.getHttpServer())
      .get(PATH)
      .set(bearer)
      .expect(200)

    expect(drafts.getJob).toHaveBeenCalledWith(`draft-${ID}`)
    expect(res.body).toEqual({
      hasNextPage: false,
      jobs: [
        {
          id: ID,
          kind: 'prompt-draft',
          status: 'RUNNING',
          queueState: 'active',
          progress: {
            stage: 'llm_streaming',
            receivedChars: 10,
            thought: `…${'x'.repeat(LIVE_THOUGHT_CHARS - 1)}`,
          },
        },
        {
          id: 'finished',
          kind: 'design-generation',
          status: 'CANCELLED',
          queueState: null,
          progress: null,
        },
      ],
    })
  })
})
