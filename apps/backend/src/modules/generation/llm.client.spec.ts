import { ConfigService } from '@nestjs/config'

import { EnvironmentVariables } from '../../config/env.validation'
import { LlmClient } from './llm.client'
import { LlmAbortedError } from './llm-aborted.error'
import { LlmNotConfiguredError } from './llm-not-configured.error'

const settings: Record<string, unknown> = {
  LLM_BASE_URL: 'https://llm.example.com/v1',
  LLM_API_KEY: 'sk-test',
  LLM_MODEL: 'qwen3.8-27b',
  LLM_TIMEOUT_MS: 1000,
  LLM_MAX_TOKENS: 2000,
  LLM_DISABLE_THINKING: true,
}
const config = (overrides: Record<string, unknown> = {}) =>
  ({
    get: (key: string) => ({ ...settings, ...overrides })[key],
  }) as unknown as ConfigService<EnvironmentVariables, true>

/** Replaces the SDK with a fake stream of chunks. */
function withStream(
  client: LlmClient,
  chunks: unknown[],
  onEach?: (i: number) => void,
) {
  const create = jest.fn(async () => ({
    async *[Symbol.asyncIterator]() {
      for (const [i, chunk] of chunks.entries()) {
        onEach?.(i)
        yield chunk
      }
    },
  }))
  ;(client as unknown as { client: unknown }).client = {
    chat: { completions: { create } },
  }

  return create
}

const delta = (content: string, finish: string | null = null) => ({
  choices: [{ delta: { content }, finish_reason: finish }],
})

describe('LlmClient', () => {
  const request = {
    messages: [{ role: 'user' as const, content: 'hi' }],
    schemaName: 'ui_design',
    schema: { type: 'object' },
  }

  it('streams a schema-constrained answer and reports usage', async () => {
    const client = new LlmClient(config())
    const create = withStream(client, [
      delta('{"a":'),
      delta('1}', 'stop'),
      { choices: [], usage: { prompt_tokens: 10, completion_tokens: 4 } },
    ])
    const seen: number[] = []

    const result = await client.structured({
      ...request,
      onDelta: (n) => seen.push(n),
    })

    expect(result).toEqual({
      content: '{"a":1}',
      finishReason: 'stop',
      usage: { promptTokens: 10, completionTokens: 4 },
    })
    expect(seen).toEqual([5, 7])
    const [body] = create.mock.calls[0] as unknown as [Record<string, unknown>]
    expect(body).toMatchObject({
      model: 'qwen3.8-27b',
      stream: true,
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'ui_design', strict: true },
      },
      chat_template_kwargs: { enable_thinking: false },
    })
  })

  it('throws instead of returning partial output when aborted', async () => {
    const client = new LlmClient(config())
    const abort = new AbortController()
    withStream(
      client,
      [delta('{"a":'), delta('1')],
      (i) => i === 1 && abort.abort(),
    )

    await expect(
      client.structured({ ...request, signal: abort.signal }),
    ).rejects.toBeInstanceOf(LlmAbortedError)
  })

  it('sends the configured reasoning effort when thinking is enabled', async () => {
    const client = new LlmClient(
      config({
        LLM_DISABLE_THINKING: false,
        LLM_REASONING_EFFORT: 'medium',
      }),
    )
    const create = withStream(client, [delta('{}', 'stop')])

    await client.structured(request)

    const [body] = create.mock.calls[0] as unknown as [Record<string, unknown>]
    expect(body.reasoning_effort).toBe('medium')
    expect(body.chat_template_kwargs).toBeUndefined()
  })

  it("uses a request's own reasoning effort over the configured one", async () => {
    const client = new LlmClient(
      config({
        LLM_DISABLE_THINKING: false,
        LLM_REASONING_EFFORT: 'xhigh',
      }),
    )
    const create = withStream(client, [delta('{}', 'stop')])

    await client.structured({ ...request, reasoningEffort: 'medium' })

    const [body] = create.mock.calls[0] as unknown as [Record<string, unknown>]
    expect(body.reasoning_effort).toBe('medium')
  })

  it('sends no reasoning effort when thinking is turned off', async () => {
    const client = new LlmClient(config({ LLM_DISABLE_THINKING: true }))
    const create = withStream(client, [delta('{}', 'stop')])

    await client.structured({ ...request, reasoningEffort: 'medium' })

    const [body] = create.mock.calls[0] as unknown as [Record<string, unknown>]
    expect(body.reasoning_effort).toBeUndefined()
  })

  it('turns thinking off for one request when asked', async () => {
    const client = new LlmClient(
      config({ LLM_DISABLE_THINKING: false, LLM_REASONING_EFFORT: 'high' }),
    )
    const create = withStream(client, [delta('{}', 'stop')])

    await client.structured({ ...request, disableThinking: true })

    const [body] = create.mock.calls[0] as unknown as [Record<string, unknown>]
    expect(body.chat_template_kwargs).toEqual({ enable_thinking: false })
    expect(body.reasoning_effort).toBeUndefined()
  })

  it('refuses to run without an endpoint and key', async () => {
    const client = new LlmClient(config({ LLM_API_KEY: undefined }))

    expect(client.configured).toBe(false)
    await expect(client.structured(request)).rejects.toBeInstanceOf(
      LlmNotConfiguredError,
    )
  })

  it('captures reasoning_content deltas during streaming', async () => {
    const client = new LlmClient(config({ LLM_DISABLE_THINKING: false }))
    const reasoningDelta = (reasoning_content: string) => ({
      choices: [{ delta: { reasoning_content }, finish_reason: null }],
    })
    withStream(client, [
      reasoningDelta('Analyzing requirements...'),
      reasoningDelta(' Choosing palette.'),
      delta('{"a":1}', 'stop'),
      { choices: [], usage: { prompt_tokens: 15, completion_tokens: 10 } },
    ])
    const thoughts: string[] = []

    const result = await client.structured({
      ...request,
      onThoughtDelta: (_chunk, total) => thoughts.push(total),
    })

    expect(result.thought).toBe('Analyzing requirements... Choosing palette.')
    expect(result.content).toBe('{"a":1}')
    expect(thoughts).toEqual([
      'Analyzing requirements...',
      'Analyzing requirements... Choosing palette.',
    ])
  })

  it('separates inline <think> tags from structured content', async () => {
    const client = new LlmClient(config({ LLM_DISABLE_THINKING: false }))
    withStream(client, [
      delta('<think>Planning variant'),
      delta(' A layout</think>{"b":2}', 'stop'),
      { choices: [], usage: { prompt_tokens: 10, completion_tokens: 8 } },
    ])

    const result = await client.structured(request)

    expect(result.thought).toBe('Planning variant A layout')
    expect(result.content).toBe('{"b":2}')
  })
})
