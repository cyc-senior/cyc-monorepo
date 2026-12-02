/**
 * One attempt at a generation job. The queue retries a failed job, and a job
 * whose worker died is run again: each run is kept in the job's
 * `outputMetadata.runs`, so every browser can show each attempt on its own.
 */
export interface JobRun {
  /** 1 for the first run. */
  attempt: number
  /** Epoch ms. */
  startedAt: number
  /** Epoch ms; missing while the run is going. */
  endedAt?: number
  /** Why the run stopped, in words for the designer; missing if it finished. */
  error?: string
}

/** A run left open when the next one starts: its worker stopped mid-way. */
export const INTERRUPTED = 'The server restarted while it was working.'

/** The runs stored in a job's `outputMetadata`, ignoring malformed entries. */
export function storedRuns(metadata: unknown): JobRun[] {
  const runs = (metadata as { runs?: unknown } | null)?.runs
  if (!Array.isArray(runs)) {
    return []
  }

  return runs.filter(
    (run): run is JobRun =>
      typeof run === 'object' &&
      run !== null &&
      typeof (run as JobRun).attempt === 'number' &&
      typeof (run as JobRun).startedAt === 'number',
  )
}

/** Starts a run: one still open is closed as interrupted first. */
export function startRun(runs: JobRun[], now: number): JobRun[] {
  const closed = runs.map((run) =>
    run.endedAt === undefined
      ? { ...run, endedAt: now, error: run.error ?? INTERRUPTED }
      : run,
  )

  return [...closed, { attempt: closed.length + 1, startedAt: now }]
}

/** Ends the open run, with why it stopped (omit when it finished). */
export function endRun(runs: JobRun[], now: number, error?: string): JobRun[] {
  return runs.map((run) =>
    run.endedAt === undefined
      ? { ...run, endedAt: now, ...(error ? { error } : {}) }
      : run,
  )
}

const READABLE: Array<[RegExp, string]> = [
  [/repeating the same chunk/i, 'The AI got stuck repeating itself.'],
  [/timed? ?out|timeout|ETIMEDOUT/i, 'The AI took too long to answer.'],
  [/rate limit|429/i, 'The AI service is busy (rate limited).'],
  [
    /ECONNRESET|ECONNREFUSED|socket hang up|fetch failed|network/i,
    'Lost the connection to the AI service.',
  ],
  [
    /InternalServerError|Bad Gateway|Service Unavailable|^5\d\d\b/i,
    'The AI service had an error.',
  ],
]

/**
 * A provider error in a few words for the chat. Gateway messages can be very
 * long (one repeated the model's blank output hundreds of times). Meant for
 * errors from outside; the job's own messages are already readable.
 */
export function readableError(message: string): string {
  for (const [pattern, text] of READABLE) {
    if (pattern.test(message)) {
      return text
    }
  }
  const first = message.split('\n').find((line) => line.trim()) ?? message

  return first.trim().slice(0, 200) || 'Something went wrong.'
}
