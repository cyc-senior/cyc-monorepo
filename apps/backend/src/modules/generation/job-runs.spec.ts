import {
  endRun,
  INTERRUPTED,
  readableError,
  startRun,
  storedRuns,
} from './job-runs'

describe('job runs', () => {
  it('starts the first run', () => {
    expect(startRun([], 100)).toEqual([{ attempt: 1, startedAt: 100 }])
  })

  it('closes a run its worker left open as interrupted', () => {
    const runs = startRun([{ attempt: 1, startedAt: 100 }], 900)

    expect(runs).toEqual([
      { attempt: 1, startedAt: 100, endedAt: 900, error: INTERRUPTED },
      { attempt: 2, startedAt: 900 },
    ])
  })

  it('keeps why a failed run stopped when the next one starts', () => {
    const failed = endRun([{ attempt: 1, startedAt: 100 }], 500, 'Too long.')

    expect(startRun(failed, 900)[0]).toEqual({
      attempt: 1,
      startedAt: 100,
      endedAt: 500,
      error: 'Too long.',
    })
  })

  it('ends only the open run, without an error when it finished', () => {
    const runs = endRun(
      [
        { attempt: 1, startedAt: 100, endedAt: 200, error: 'x' },
        { attempt: 2, startedAt: 300 },
      ],
      400,
    )

    expect(runs[1]).toEqual({ attempt: 2, startedAt: 300, endedAt: 400 })
    expect(runs[0].error).toBe('x')
  })

  it('reads runs from stored metadata, skipping bad entries', () => {
    expect(storedRuns(null)).toEqual([])
    expect(storedRuns({ runs: 'no' })).toEqual([])
    expect(
      storedRuns({ runs: [{ attempt: 1, startedAt: 5 }, { attempt: 'x' }] }),
    ).toEqual([{ attempt: 1, startedAt: 5 }])
  })

  it('turns provider errors into a few words', () => {
    expect(
      readableError(
        `litellm.InternalServerError: The model is repeating the same chunk = ${'\n'.repeat(300)}`,
      ),
    ).toBe('The AI got stuck repeating itself.')
    expect(readableError('Request timed out.')).toBe(
      'The AI took too long to answer.',
    )
    expect(readableError('\n\nSomething odd\nmore')).toBe('Something odd')
  })
})
