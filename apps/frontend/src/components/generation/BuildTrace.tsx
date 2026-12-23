"use client";

import * as React from "react";
import type { IconSvgElement } from "@hugeicons/react";
import {
  AiBrain01Icon,
  Alert02Icon,
  CheckmarkCircle02Icon,
  File01Icon,
  Loading03Icon,
  SecurityCheckIcon,
  SourceCodeIcon,
  Wrench01Icon,
} from "@hugeicons/core-free-icons";
import { HugeIcon } from "@/components/ui/huge-icon";
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace";
import type { VariantTraceItem } from "@/components/generation/use-job-stream";
import type {
  GenerationJob,
  GenerationOutputVariant,
  GenerationProgress,
} from "@/lib/generation-client";

/*
 * The live trace of a design build (persona, then each design's thinking,
 * HTML, checks and repairs). Shown in the refine chat while a build runs and
 * in the preview pane until each design is saved.
 */

const DESIGN_SYSTEM_NAMES: Record<string, string> = {
  SHADCN: "shadcn/ui",
  MUI: "MUI",
};

export function buildContext(job: GenerationJob): { designSystem: string; standard: string } {
  return {
    designSystem:
      DESIGN_SYSTEM_NAMES[job.uiLibrary] ?? job.inputSnapshot?.intent?.designSystem ?? job.uiLibrary,
    standard: job.inputSnapshot?.intent?.designStandards?.[0] ?? "WCAG 2.2 AA",
  };
}

type TraceState = "running" | "done" | "error" | "pending";

/** Phase icon of a trace step; every running step shows the same spinner. */
function TraceStateIcon({ state, icon }: { state: TraceState; icon: IconSvgElement }) {
  if (state === "running") {
    return <HugeIcon icon={Loading03Icon} size={16} className="animate-spin" />;
  }
  if (state === "error") {
    return <HugeIcon icon={Alert02Icon} size={16} />;
  }
  return <HugeIcon icon={icon} size={16} />;
}

/** Streamed model reasoning inside an open trace step. */
function ThoughtText({ children }: { children: React.ReactNode }) {
  return (
    <p className="max-h-48 overflow-y-auto whitespace-pre-wrap text-xs select-text">{children}</p>
  );
}

const PHASE_ICONS: Record<VariantTraceItem["phase"], IconSvgElement> = {
  thinking: AiBrain01Icon,
  generating: SourceCodeIcon,
  checking: SecurityCheckIcon,
  repairing: Wrench01Icon,
  ready: CheckmarkCircle02Icon,
};

function traceState(status: VariantTraceItem["status"]): TraceState {
  if (status === "running") return "running";
  if (status === "error") return "error";
  return "done";
}

function lineStatus(state: TraceState): "running" | "error" | undefined {
  return state === "running" || state === "error" ? state : undefined;
}

/**
 * What the markup check found. The check reads static markup only (no
 * contrast, focus order or zoom), so it never claims more than that.
 */
function CheckResults({
  running,
  standard,
  designSystem,
  outputVariant,
}: {
  running: boolean;
  standard: string;
  designSystem: string;
  outputVariant?: GenerationOutputVariant;
}) {
  if (running || !outputVariant) {
    return (
      <p>
        Checking the markup against {standard} rules and {designSystem} components…
      </p>
    );
  }
  if (!outputVariant.passed) {
    const issues = outputVariant.issues ?? [];
    return (
      <>
        <p className="text-destructive">
          Still failing after {outputVariant.attempts} attempt
          {outputVariant.attempts === 1 ? "" : "s"}:
        </p>
        <ul className="list-disc space-y-0.5 pl-4">
          {issues.slice(0, 6).map((issue, i) => (
            <li key={i}>
              {issue.criterion ? `WCAG ${issue.criterion}: ` : ""}
              {issue.message}
            </li>
          ))}
        </ul>
      </>
    );
  }
  const warnings = outputVariant.warnings ?? 0;
  const removed = outputVariant.removed ?? [];
  return (
    <>
      <p>
        Passed {standard} markup rules and {designSystem} component checks
        {outputVariant.attempts > 1 ? ` after ${outputVariant.attempts} attempts` : ""}.
      </p>
      <p>
        {warnings === 0
          ? "No warnings."
          : `${warnings} warning${warnings === 1 ? "" : "s"} left to review.`}
      </p>
      {removed.length > 0 && <p>Removed for safety: {removed.slice(0, 4).join(", ")}.</p>}
      <p className="text-muted-foreground/70">
        Static markup only: contrast, focus order and zoom are not checked here.
      </p>
    </>
  );
}

/**
 * The steps of one design: the live ones while it is made, else rebuilt from
 * the job's stored result (only measured values, never a guess).
 */
export function getVariantTraces(
  variantIdx: number,
  label: string,
  standard: string,
  liveTraces: VariantTraceItem[],
  outputVariant?: GenerationOutputVariant,
  thought?: string,
  active = false
): VariantTraceItem[] {
  const effectiveThought = thought ?? outputVariant?.thought;

  if (liveTraces.length > 0) {
    const items = liveTraces.map((item) =>
      item.phase === "thinking" && (item.attempt ?? 1) === 1 && !item.thought && effectiveThought
        ? { ...item, thought: effectiveThought }
        : item
    );
    if (outputVariant && !outputVariant.passed) {
      const failed: VariantTraceItem = {
        id: "checking-final",
        phase: "checking",
        status: "error",
        title: "Couldn't pass the markup & UI kit check",
      };
      return [...items.filter((i) => i.phase !== "checking" && i.phase !== "ready"), failed];
    }
    return items;
  }

  if (outputVariant) {
    const list: VariantTraceItem[] = [];
    const thinkingSeconds =
      outputVariant.thinkingMs !== undefined
        ? Math.max(1, Math.round(outputVariant.thinkingMs / 1000))
        : undefined;
    if (effectiveThought) {
      list.push({
        id: "thinking-1",
        phase: "thinking",
        status: "done",
        attempt: 1,
        title:
          thinkingSeconds !== undefined
            ? `Thought for ${thinkingSeconds} second${thinkingSeconds === 1 ? "" : "s"}`
            : "Thought",
        thought: effectiveThought,
        thoughtDurationSeconds: thinkingSeconds,
      });
    }
    list.push({
      id: "generating-1",
      phase: "generating",
      status: "done",
      attempt: 1,
      title: `Generated Variant ${label} HTML`,
      outputTokens: outputVariant.completionTokens,
    });
    list.push({
      id: "checking-1",
      phase: "checking",
      status: outputVariant.passed ? "done" : "error",
      attempt: 1,
      title: outputVariant.passed
        ? `Checked markup against ${standard} & the UI kit`
        : "Couldn't pass the markup & UI kit check",
    });
    if (outputVariant.attempts > 1) {
      list.push({
        id: `repairing-${outputVariant.attempts}`,
        phase: "repairing",
        status: "done",
        title: `Polished Variant ${label}`,
        attempt: outputVariant.attempts,
      });
    }
    if (outputVariant.passed) {
      list.push({ id: "ready", phase: "ready", status: "done", title: "Variant saved" });
    }
    return list;
  }

  if (active) {
    return [
      {
        id: "thinking-1",
        phase: "thinking",
        status: "running",
        attempt: 1,
        title: "Thinking…",
        thought: effectiveThought,
      },
    ];
  }
  return [];
}

/** The steps of one design, as a trace list. */
export function VariantTrace({
  items,
  index,
  standard,
  designSystem,
  outputVariant,
  openThoughtKey,
  onToggleThought,
  className,
}: {
  items: VariantTraceItem[];
  index: number;
  standard: string;
  designSystem: string;
  outputVariant?: GenerationOutputVariant;
  openThoughtKey: string | null;
  onToggleThought: (key: string, open: boolean) => void;
  className?: string;
}) {
  return (
    <Trace className={className}>
      {items.map((item) => {
        const state = traceState(item.status);
        const icon = (
          <TraceIcon>
            <TraceStateIcon state={state} icon={PHASE_ICONS[item.phase]} />
          </TraceIcon>
        );

        if (item.phase === "thinking") {
          const running = state === "running";
          const thoughtKey = `v${index}-${item.id}`;
          const tokens = running ? item.thoughtTokens : undefined;
          const line = (
            <TraceLine status={lineStatus(state)}>
              {icon}
              <TraceTitle>{running ? "Thinking…" : item.title}</TraceTitle>
              {tokens ? <TraceDescription>~{tokens.toLocaleString()} tokens</TraceDescription> : null}
            </TraceLine>
          );
          if (!item.thought) return <div key={item.id}>{line}</div>;
          return (
            <TraceCollapsible
              key={item.id}
              open={openThoughtKey === thoughtKey}
              onOpenChange={(open) => onToggleThought(thoughtKey, open)}
            >
              <TraceCollapsibleTrigger>{line}</TraceCollapsibleTrigger>
              <TraceCollapsibleContent>
                <ThoughtText>{item.thought}</ThoughtText>
              </TraceCollapsibleContent>
            </TraceCollapsible>
          );
        }

        if (item.phase === "checking") {
          return (
            <TraceCollapsible key={item.id}>
              <TraceCollapsibleTrigger>
                <TraceLine status={lineStatus(state)}>
                  {icon}
                  <TraceTitle>{item.title}</TraceTitle>
                </TraceLine>
              </TraceCollapsibleTrigger>
              <TraceCollapsibleContent className="space-y-1 text-xs">
                <CheckResults
                  running={state === "running"}
                  standard={standard}
                  designSystem={designSystem}
                  outputVariant={outputVariant}
                />
              </TraceCollapsibleContent>
            </TraceCollapsible>
          );
        }

        const tokens =
          item.phase === "generating" || item.phase === "repairing" ? item.outputTokens : undefined;
        return (
          <div key={item.id}>
            <TraceLine status={lineStatus(state)}>
              {icon}
              <TraceTitle>{item.title}</TraceTitle>
              {tokens ? (
                <TraceDescription>
                  {/* Live counts are estimated from streamed text. */}
                  {state === "running" ? "~" : ""}
                  {tokens.toLocaleString()} tokens
                </TraceDescription>
              ) : null}
            </TraceLine>
          </div>
        );
      })}
    </Trace>
  );
}

/** Reading the intent and, if asked, drafting a persona from the prompt. */
export function IntentTrace({
  job,
  progress,
  personaThought,
  designSystem,
  standard,
  openThoughtKey,
  onToggleThought,
}: {
  job: GenerationJob;
  progress: GenerationProgress | null;
  personaThought: string | null;
  designSystem: string;
  standard: string;
  openThoughtKey: string | null;
  onToggleThought: (key: string, open: boolean) => void;
}) {
  const personaRunning = progress?.stage === "persona";
  const thought = personaThought ?? job.outputMetadata?.personaThought;
  return (
    <Trace>
      <TraceCollapsible>
        <TraceCollapsibleTrigger>
          <TraceLine>
            <TraceIcon>
              <HugeIcon icon={File01Icon} size={16} />
            </TraceIcon>
            <TraceTitle>Design intent &amp; context</TraceTitle>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent className="space-y-1 text-xs">
          <p>Feature: &ldquo;{job.inputSnapshot?.stories?.[0]?.title ?? "Primary user workflow"}&rdquo;</p>
          <p>UI library: {designSystem}</p>
          <p>Standard: {standard}</p>
        </TraceCollapsibleContent>
      </TraceCollapsible>
      {job.inputSnapshot?.synthesizePersona && (
        <TraceCollapsible
          open={openThoughtKey === "persona"}
          onOpenChange={(open) => onToggleThought("persona", open)}
        >
          <TraceCollapsibleTrigger>
            <TraceLine status={personaRunning ? "running" : undefined}>
              <TraceIcon>
                <TraceStateIcon state={personaRunning ? "running" : "done"} icon={AiBrain01Icon} />
              </TraceIcon>
              <TraceTitle>
                {personaRunning ? "Drafting a persona from your prompt…" : "Drafted a persona from your prompt"}
              </TraceTitle>
            </TraceLine>
          </TraceCollapsibleTrigger>
          <TraceCollapsibleContent>
            <ThoughtText>
              {thought || "Synthesized a target user persona from your prompt and the project's design intent."}
            </ThoughtText>
          </TraceCollapsibleContent>
        </TraceCollapsible>
      )}
    </Trace>
  );
}

/**
 * Which reasoning is open: the running one opens by itself and closes when
 * the next step starts, unless the designer opened or closed one by hand.
 */
export function useThoughtFocus(runningKey: string | null, settled: boolean) {
  const [prevRunning, setPrevRunning] = React.useState<string | null>(null);
  const [opened, setOpened] = React.useState<string | null>(null);
  const [closed, setClosed] = React.useState<string | null>(null);

  if (runningKey !== prevRunning) {
    setPrevRunning(runningKey);
    setOpened(null);
    setClosed(null);
  }

  const openKey = settled ? opened : (opened ?? (closed === runningKey ? null : runningKey));
  const toggle = React.useCallback((key: string, open: boolean) => {
    setOpened(open ? key : null);
    setClosed(open ? null : key);
  }, []);
  return [openKey, toggle] as const;
}

/** Short status of the step running now, for a chat line. */
export function stageLabel(progress: GenerationProgress | null): string {
  switch (progress?.stage) {
    case "thinking":
      return "Reasoning about layout";
    case "generating":
      return "Laying out";
    case "checking":
      return "Checking accessibility";
    case "repairing":
      return "Polishing";
    case "saving":
    case "saved":
      return "Saving";
    default:
      return "Starting";
  }
}
