import { BadRequestException, ConflictException } from '@nestjs/common'

import { PrismaService } from '../../prisma/prisma.service'
import { PromptDraftEvents } from '../generation/prompt-draft-events.service'
import { PromptDraftQueue } from '../generation/prompt-draft-queue.service'
import { PromptDrafter } from '../generation/prompt-drafter'
import { DRAFT_LOST, DRAFT_STOPPED, RoundsService } from './rounds.service'

describe('RoundsService', () => {
  const txMock = {
    $executeRaw: jest.fn(),
    testSession: {
      count: jest.fn().mockResolvedValue(0),
    },
    designRound: {
      updateMany: jest.fn(),
    },
    designDecision: {
      create: jest.fn().mockResolvedValue({}),
    },
    userStory: {
      findFirst: jest.fn(),
      updateMany: jest.fn(),
    },
    promptDraftJob: {
      updateMany: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
  }
  const prisma = {
    designRound: {
      findFirstOrThrow: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    userStory: {
      findFirst: jest.fn(),
    },
    promptDraftJob: {
      findUnique: jest.fn(),
    },
    $transaction: jest.fn((cb) => cb(txMock)),
  }
  const drafter = {
    configured: false,
    draft: jest.fn(),
  }
  const draftQueue = {
    enqueue: jest.fn(),
    latestProgress: jest.fn(),
    state: jest.fn(),
    withdraw: jest.fn(),
  }
  const draftEvents = {
    forStory: jest.fn(),
  }
  const service = new RoundsService(
    prisma as unknown as PrismaService,
    drafter as unknown as PromptDrafter,
    draftQueue as unknown as PromptDraftQueue,
    draftEvents as unknown as PromptDraftEvents,
  )
  const round = (overrides = {}) => ({
    id: 'r-2',
    projectId: 'p-1',
    roundNumber: 2,
    status: 'DRAFT',
    approvedAt: null,
    ...overrides,
  })

  beforeEach(() => {
    jest.resetAllMocks()
    prisma.designRound.update.mockResolvedValue({})
    txMock.testSession.count.mockResolvedValue(0)
    txMock.designDecision.create.mockResolvedValue({})
    prisma.$transaction.mockImplementation((cb) => cb(txMock))
  })

  describe('update', () => {
    it('only approves through the approve endpoint', async () => {
      prisma.designRound.findFirstOrThrow.mockResolvedValue(round())

      await expect(
        service.update('p-1', 'r-2', { status: 'APPROVED' }),
      ).rejects.toBeInstanceOf(BadRequestException)
    })

    it('freezes an approved round apart from archiving it', async () => {
      prisma.designRound.findFirstOrThrow.mockResolvedValue(
        round({ status: 'APPROVED', approvedAt: new Date() }),
      )

      await expect(
        service.update('p-1', 'r-2', { title: 'renamed' }),
      ).rejects.toBeInstanceOf(ConflictException)
      await expect(
        service.update('p-1', 'r-2', { status: 'ARCHIVED', title: 'x' }),
      ).rejects.toBeInstanceOf(ConflictException)
      await service.update('p-1', 'r-2', { status: 'ARCHIVED' })
      expect(prisma.designRound.update).toHaveBeenCalledTimes(1)
    })

    it('keeps an archived-after-approval round from being reopened', async () => {
      prisma.designRound.findFirstOrThrow.mockResolvedValue(
        round({ status: 'ARCHIVED', approvedAt: new Date() }),
      )

      await expect(
        service.update('p-1', 'r-2', { status: 'DRAFT' }),
      ).rejects.toBeInstanceOf(ConflictException)
    })

    it('requires the parent to be an earlier round', async () => {
      prisma.designRound.findFirstOrThrow
        .mockResolvedValueOnce(round({ roundNumber: 2 }))
        .mockResolvedValueOnce(round({ id: 'r-3', roundNumber: 3 }))

      await expect(
        service.update('p-1', 'r-2', { parentRoundId: 'r-3' }),
      ).rejects.toBeInstanceOf(BadRequestException)
    })
  })

  describe('approve', () => {
    it('records the approver', async () => {
      prisma.designRound.findFirstOrThrow.mockResolvedValue(round())
      txMock.designRound.updateMany.mockResolvedValue({ count: 1 })

      await service.approve('p-1', 'r-2', 'user-1')

      expect(txMock.designRound.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'r-2',
          projectId: 'p-1',
          status: { notIn: ['APPROVED', 'ARCHIVED'] },
        },
        data: expect.objectContaining({
          status: 'APPROVED',
          approvedById: 'user-1',
          approvedAt: expect.any(Date),
        }),
      })
    })

    it('loses the race gracefully when already approved', async () => {
      prisma.designRound.findFirstOrThrow.mockResolvedValue(round())
      txMock.designRound.updateMany.mockResolvedValue({ count: 0 })

      await expect(
        service.approve('p-1', 'r-2', 'user-1'),
      ).rejects.toBeInstanceOf(ConflictException)
    })
  })

  describe('cancelDraftPrompt', () => {
    it('cancels the running draft and takes it off the queue', async () => {
      txMock.userStory.findFirst.mockResolvedValue({ draftJobId: 'run-1' })
      txMock.promptDraftJob.updateMany.mockResolvedValue({ count: 1 })
      draftQueue.withdraw.mockResolvedValue(undefined)

      await expect(
        service.cancelDraftPrompt('p-1', 's-1', 'user-1'),
      ).resolves.toEqual({ status: 'CANCELLED', error: DRAFT_STOPPED })

      expect(txMock.promptDraftJob.updateMany).toHaveBeenCalledWith({
        where: { id: 'run-1', status: { in: ['QUEUED', 'RUNNING'] } },
        data: { status: 'CANCELLED', finishedAt: expect.any(Date) },
      })
      expect(txMock.userStory.updateMany).toHaveBeenCalledWith({
        where: { id: 's-1', draftJobId: 'run-1' },
        data: { draftStatus: 'CANCELLED', draftError: DRAFT_STOPPED },
      })
      expect(txMock.auditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          actorId: 'user-1',
          action: 'PromptDraftJob.cancel',
          entityId: 'run-1',
        }),
      })
      expect(draftQueue.withdraw).toHaveBeenCalledWith('run-1')
    })

    it('refuses when the draft already finished', async () => {
      txMock.userStory.findFirst.mockResolvedValue({ draftJobId: 'run-1' })
      txMock.promptDraftJob.updateMany.mockResolvedValue({ count: 0 })

      await expect(
        service.cancelDraftPrompt('p-1', 's-1', 'user-1'),
      ).rejects.toBeInstanceOf(ConflictException)
      expect(txMock.userStory.updateMany).not.toHaveBeenCalled()
      expect(draftQueue.withdraw).not.toHaveBeenCalled()
    })
  })

  describe('draft snapshot', () => {
    const snapshot = () =>
      (
        service as unknown as {
          draftSnapshot(p: string, s: string, j: string): Promise<unknown>
        }
      ).draftSnapshot('p-1', 's-1', 'run-1')

    beforeEach(() => {
      prisma.userStory.findFirst.mockResolvedValue({ draftStatus: 'RUNNING' })
      txMock.promptDraftJob.updateMany.mockResolvedValue({ count: 1 })
    })

    it('fails a draft the queue lost', async () => {
      draftQueue.state.mockResolvedValue('missing')
      prisma.promptDraftJob.findUnique.mockResolvedValue({
        createdAt: new Date(Date.now() - 60_000),
      })

      await expect(snapshot()).resolves.toEqual({
        type: 'error',
        data: DRAFT_LOST,
      })
      expect(txMock.userStory.updateMany).toHaveBeenCalledWith({
        where: { id: 's-1', draftJobId: 'run-1' },
        data: { draftStatus: 'FAILED', draftError: DRAFT_LOST },
      })
    })

    it('fails a draft the queue settled without the database knowing', async () => {
      draftQueue.state.mockResolvedValue('failed')

      await expect(snapshot()).resolves.toMatchObject({ type: 'error' })
    })

    it('waits for a draft that is about to be queued', async () => {
      draftQueue.state.mockResolvedValue('missing')
      prisma.promptDraftJob.findUnique.mockResolvedValue({
        createdAt: new Date(),
      })

      await expect(snapshot()).resolves.toMatchObject({ type: 'progress' })
      expect(txMock.promptDraftJob.updateMany).not.toHaveBeenCalled()
    })

    it('leaves a draft the queue is running', async () => {
      draftQueue.state.mockResolvedValue('active')

      await expect(snapshot()).resolves.toMatchObject({ type: 'progress' })
      expect(txMock.promptDraftJob.updateMany).not.toHaveBeenCalled()
    })
  })
})
