import {
  savedVariants,
  StoredVariant,
  summarize,
} from './design-generation.processor'
import { VariantResult } from './design-generator.service'

const timing = { startedAt: 1_000, thinkingMs: 200, durationMs: 900 }
const usage = { promptTokens: 10, completionTokens: 20 }

const passed = {
  passed: true,
  title: 'Calm list',
  rationale: 'Fewer choices.',
  html: '<main></main>',
  report: { warnings: 1, removed: ['script'] },
  attempts: 1,
  usage,
} as unknown as VariantResult

const failed: VariantResult = {
  passed: false,
  issues: [{ criterion: '1.1.1', message: 'Image has no alt text.' }],
  attempts: 3,
  usage,
} as unknown as VariantResult

function stored(variant: number, variantId?: string): StoredVariant {
  return {
    variant,
    passed: Boolean(variantId),
    attempts: 1,
    ...timing,
    ...usage,
    variantId,
  }
}

describe('summarize', () => {
  it('keeps the saved id, timing and tokens of a design that passed', () => {
    expect(summarize(1, passed, timing, 'v1')).toMatchObject({
      variant: 1,
      passed: true,
      variantId: 'v1',
      startedAt: 1_000,
      durationMs: 900,
      promptTokens: 10,
      completionTokens: 20,
      title: 'Calm list',
      warnings: 1,
    })
  })

  it('keeps the issues of a design that failed, with no id', () => {
    const summary = summarize(2, failed, timing)
    expect(summary.variantId).toBeUndefined()
    expect(summary.issues).toEqual([
      { criterion: '1.1.1', message: 'Image has no alt text.' },
    ])
  })
})

describe('savedVariants', () => {
  it('reuses only designs whose saved variant still exists', () => {
    const metadata = {
      variants: [stored(1, 'v1'), stored(2), stored(3, 'gone')],
    }
    expect(
      savedVariants(metadata, new Set(['v1'])).map((v) => v.variant),
    ).toEqual([1])
  })

  it('reuses nothing on a first attempt', () => {
    expect(savedVariants(null, new Set())).toEqual([])
    expect(savedVariants({ usage: {} }, new Set(['v1']))).toEqual([])
  })
})
