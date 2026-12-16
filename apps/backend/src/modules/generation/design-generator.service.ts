import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { z } from 'zod'

import { llmJsonSchema } from '../../common/json-schema'
import { logEvent } from '../../common/logging/log-event'
import { EnvironmentVariables } from '../../config/env.validation'
import {
  checkHtml,
  fixContrast,
  HtmlIssue,
  HtmlReport,
} from '../design/html/check-html'
import { MAX_HTML_BYTES } from '../design/html/sanitize-html-design'
import { applyUiKit, normalizeKitMarkup } from '../design/html/ui-kits'
import { defaultIconSet } from '../design/html/ui-kits/brand'
import {
  accessibilityStandard,
  asConversation,
  contrastMinimums,
  GenerationInput,
  PersonaInput,
  repairPrompt,
} from './design-prompts'
import { GenerationProgress } from './generation.constants'
import { LlmClient, LlmMessage } from './llm.client'

const designSchema = z
  .object({
    title: z.string().min(1).max(160),
    rationale: z.string().min(1).max(2000),
    html: z.string().min(50).max(MAX_HTML_BYTES),
  })
  .strict()

const DESIGN_JSON_SCHEMA = llmJsonSchema(designSchema)

interface Usage {
  promptTokens: number
  completionTokens: number
}

export type VariantResult =
  | {
      passed: true
      title: string
      rationale: string
      /** Sanitized document. */
      html: string
      report: HtmlReport
      attempts: number
      usage: Usage
      thought?: string
    }
  | {
      passed: false
      issues: HtmlIssue[]
      attempts: number
      usage: Usage
      thought?: string
    }

export interface VariantRequest {
  input: GenerationInput
  /** Personas to design for; the persona artifact of the prompt comes first. */
  personas: PersonaInput[]
  index: number
  total: number
  previous: Array<{ title: string; rationale: string }>
  /** Problems an earlier attempt at this design could not fix. */
  avoid?: string[]
}

export interface GenerationHooks {
  signal?: AbortSignal
  progress?: (progress: Omit<GenerationProgress, 'variant' | 'of'>) => void
}

/**
 * Generates one high-fidelity HTML design with the LLM from the prompt
 * template (project, design intent, personas, stories, request), then
 * sanitizes and checks it (structure, WCAG 2.1 AA markup, brand colors,
 * platforms). A failing design goes back to the model with its issues, up to
 * `DESIGN_REPAIR_ATTEMPTS` times; one that still fails is not returned.
 */
@Injectable()
export class DesignGenerator {
  private readonly logger = new Logger(DesignGenerator.name)
  private readonly repairs: number
  /** Reasoning effort for a change to an existing design (unset: the default). */
  private readonly refineEffort: EnvironmentVariables['LLM_REFINE_REASONING_EFFORT']
  /** A change to an existing design skips reasoning. */
  private readonly refineNoThinking: boolean

  constructor(
    private readonly llm: LlmClient,
    config: ConfigService<EnvironmentVariables, true>,
  ) {
    this.repairs = config.get('DESIGN_REPAIR_ATTEMPTS', { infer: true })
    this.refineEffort = config.get('LLM_REFINE_REASONING_EFFORT', {
      infer: true,
    })
    this.refineNoThinking = config.get('LLM_REFINE_DISABLE_THINKING', {
      infer: true,
    })
  }

  async generate(
    request: VariantRequest,
    hooks: GenerationHooks = {},
  ): Promise<VariantResult> {
    const { input } = request
    const messages: LlmMessage[] = asConversation(input, request.personas, {
      index: request.index,
      total: request.total,
      previous: request.previous,
      avoid: request.avoid,
    })
    const context = {
      platforms: input.project.platforms,
      brandColors: Object.values(input.intent.colors).filter(
        (color): color is string => Boolean(color),
      ),
      designSystem: input.intent.designSystem,
      requireKit: true,
      standard: accessibilityStandard(input.intent.designStandards),
      iconSet:
        input.intent.iconSet ?? defaultIconSet(input.intent.designSystem),
    }
    const usage: Usage = { promptTokens: 0, completionTokens: 0 }
    let issues: HtmlIssue[] = []
    let currentThought = ''

    for (let attempt = 1; attempt <= this.repairs + 1; attempt++) {
      currentThought = ''
      let totalThoughtChars = 0
      hooks.progress?.({
        stage: 'thinking',
        attempt,
      })
      const completion = await this.llm.structured({
        messages,
        schemaName: 'html_design',
        schema: DESIGN_JSON_SCHEMA,
        temperature: attempt === 1 ? 0.8 : 0.4,
        signal: hooks.signal,
        // A refinement edits a finished design: it needs less reasoning.
        reasoningEffort: request.input.baseDesign
          ? this.refineEffort
          : undefined,
        disableThinking:
          request.input.baseDesign && this.refineNoThinking ? true : undefined,
        onThoughtDelta: (_chunk, totalThought) => {
          currentThought = totalThought
          totalThoughtChars = totalThought.length
          hooks.progress?.({
            stage: 'thinking',
            attempt,
            thought: currentThought,
            thoughtChars: totalThoughtChars,
          })
        },
        onDelta: (receivedChars) =>
          hooks.progress?.({
            stage: attempt === 1 ? 'generating' : 'repairing',
            attempt,
            receivedChars,
            ...(totalThoughtChars > 0
              ? { thoughtChars: totalThoughtChars }
              : {}),
          }),
      })
      usage.promptTokens += completion.usage.promptTokens
      usage.completionTokens += completion.usage.completionTokens

      hooks.progress?.({ stage: 'checking', attempt })
      const parsed = this.parse(completion.content, completion.finishReason)
      if ('issues' in parsed) {
        issues = parsed.issues
      } else {
        // The design system's stylesheet and brand tokens are added here, not
        // written by the model; the check then requires kit components.
        // Guardrail: kit components written as class names get their slot.
        const normalized = normalizeKitMarkup(
          parsed.html,
          input.intent.designSystem,
        )
        const kitted = applyUiKit(
          normalized.html,
          input.intent.designSystem,
          input.intent.colors,
          contrastMinimums(context.standard).normal,
          { fonts: input.intent.fonts, iconSet: context.iconSet },
        )
        // Guardrail: text colors that miss the contrast minimum on their own
        // background are adjusted instead of failing the design.
        const contrast = fixContrast(kitted, context.standard)
        const check = checkHtml(contrast.html, context)
        check.report.issues.push(
          ...contrast.fixed.map((message) => ({
            rule: 'wcag' as const,
            criterion: /\bAAA\b/i.test(context.standard) ? '1.4.6' : '1.4.3',
            severity: 'warning' as const,
            message: `Contrast adjusted automatically: ${message}`,
          })),
        )
        if (normalized.marked > 0) {
          check.report.issues.push({
            rule: 'kit',
            severity: 'warning',
            message: `${normalized.marked} element(s) named a kit component by class; they were given the matching data-slot.`,
          })
        }
        check.report.warnings +=
          contrast.fixed.length + (normalized.marked > 0 ? 1 : 0)
        this.logger.log(
          logEvent('design.checked', {
            variant: request.index,
            attempt,
            passed: check.report.passed,
            errors: check.report.errors,
            warnings: check.report.warnings,
            contrastFixes: contrast.fixed.length,
            slotFixes: normalized.marked,
            bytes: check.report.bytes,
          }),
        )
        if (check.report.passed) {
          return {
            passed: true,
            title: parsed.title,
            rationale: parsed.rationale,
            html: check.html,
            report: check.report,
            attempts: attempt,
            usage,
            thought: currentThought || undefined,
          }
        }
        issues = check.report.issues.filter(
          (issue) => issue.severity === 'error',
        )
      }
      hooks.progress?.({ stage: 'checking', attempt, errors: issues.length })
      messages.push(
        { role: 'assistant', content: completion.content },
        { role: 'user', content: repairPrompt(issues) },
      )
    }

    return {
      passed: false,
      issues,
      attempts: this.repairs + 1,
      usage,
      thought: currentThought || undefined,
    }
  }

  private parse(
    content: string,
    finishReason: string | null,
  ): z.infer<typeof designSchema> | { issues: HtmlIssue[] } {
    const fail = (message: string) => ({
      issues: [
        { rule: 'structure' as const, severity: 'error' as const, message },
      ],
    })
    if (finishReason === 'length') {
      return fail(
        'The answer was cut off: make the document shorter (less repetition, simpler SVGs).',
      )
    }
    let json: unknown
    try {
      json = JSON.parse(content)
    } catch {
      return fail('The answer was not valid JSON.')
    }
    const parsed = designSchema.safeParse(json)

    return parsed.success
      ? parsed.data
      : fail(
          `The answer did not match the schema: ${parsed.error.issues[0]?.message ?? 'invalid'}.`,
        )
  }
}
