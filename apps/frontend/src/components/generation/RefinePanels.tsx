"use client";

import * as React from "react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from "@/components/ui/code-block";
import { useHighlightedCode } from "@/hooks/use-highlighted-code";
import { FieldError } from "@/components/ui/form-field";
import { HugeIcon } from "@/components/ui/huge-icon";
import { Trace, TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace";
import {
  Alert02Icon,
  ArrowUp02Icon,
  BracketsIcon,
  Cancel01Icon,
  CodeIcon,
  CommentAdd01Icon,
  Loading03Icon
} from "@hugeicons/core-free-icons";
import { cn } from "@/lib/utils";
import {
  componentDocument,
  componentFileName,
  DesignComponent,
  formatHtml,
} from "./html-components";
import { kitComponentCode } from "./kit-code";
import { Elapsed } from "./Elapsed";
import { ChatText } from "./ChatText";
import { kitName, type KitOverride } from "@/lib/generation-client";
import {
  DesignVersion,
  PinnedComment,
  timeAgo,
  versionName,
} from "./versions";

/* ------------------------------------------------------------------ */
/* Code                                                                */
/* ------------------------------------------------------------------ */

export function CodeEmptyState() {
  return (
    <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center gap-4 rounded-[10px] bg-cyc-bg-brand px-8 text-center">
      <HugeIcon icon={BracketsIcon} size={24} className="text-primary" />
      <p className="font-heading text-xl font-medium leading-7 text-brand-foreground">
        Pick any component to see source code.
      </p>
    </div>
  );
}

export function ComponentCode({ component }: { component: DesignComponent }) {
  // Kit designs show the component code a developer writes (shadcn/MUI JSX);
  // older designs show their HTML.
  const { fileName, code, language } = React.useMemo(() => {
    if (component.kit) {
      const doc = new DOMParser().parseFromString(`<body>${component.html}</body>`, "text/html");
      const el = doc.body.firstElementChild;
      if (el) {
        const kit = kitComponentCode(el, component.kit, component.name, component.type);
        return { fileName: kit.fileName, code: kit.lines.join("\n"), language: "tsx" };
      }
    }
    return {
      fileName: componentFileName(component.name, component.type),
      code: formatHtml(component.html).join("\n"),
      language: "html",
    };
  }, [component]);
  const lines = useHighlightedCode(code, language);

  return (
    <CodeBlock size="sm" className="min-h-0 data-[size=sm]:rounded-[10px]">
      <CodeBlockHeader>
        <CodeBlockTitle>
          <HugeIcon icon={CodeIcon} size={14} />
          {fileName}
        </CodeBlockTitle>
        <CodeBlockActions>
          <CodeBlockCopyButton value={code} />
        </CodeBlockActions>
      </CodeBlockHeader>
      <CodeBlockContent lineNumbers wrap>
        {lines.map((line, i) => (
          <CodeBlockLine key={i}>{line}</CodeBlockLine>
        ))}
      </CodeBlockContent>
    </CodeBlock>
  );
}

/* ------------------------------------------------------------------ */
/* Components bento                                                    */
/* ------------------------------------------------------------------ */

/** A component's mini preview, with a spinner until its document loads. */
function ComponentPreview({ title, srcDoc }: { title: string; srcDoc: string }) {
  const [loaded, setLoaded] = React.useState(false);
  return (
    <>
      <iframe
        title={title}
        srcDoc={srcDoc}
        sandbox=""
        tabIndex={-1}
        onLoad={() => setLoaded(true)}
        className="pointer-events-none absolute left-0 top-0 h-[200%] w-[200%] origin-top-left scale-50 border-0"
      />
      {!loaded && (
        <div className="absolute inset-0 flex items-center justify-center bg-card" aria-hidden="true">
          <HugeIcon icon={Loading03Icon} size={16} className="animate-spin text-muted-foreground" />
        </div>
      )}
    </>
  );
}

/** "Off-kit" tag for something that restyles UI kit components; nothing otherwise. */
export function OffKitBadge({
  overrides,
  uiLibrary,
}: {
  overrides?: KitOverride[];
  uiLibrary?: string;
}) {
  if (!overrides?.length) return null;
  const details = overrides.map((o) => `${o.component} (${o.properties.join(", ")})`).join("; ");
  return (
    <span
      title={`Not in the ${kitName(uiLibrary)} kit: ${details}`}
      className="shrink-0 rounded-[4px] border border-amber-300 bg-amber-50 px-1.5 py-px text-xs font-normal leading-4 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
    >
      Off-kit
    </span>
  );
}

export function ComponentsBento({
  designHtml,
  components,
  selectedId,
  onSelect,
  loading = false,
  kitOverrides = [],
  uiLibrary,
}: {
  designHtml: string;
  components: DesignComponent[];
  selectedId: string | null;
  onSelect: (component: DesignComponent) => void;
  /** Still finding the components of the design. */
  loading?: boolean;
  /** Kit components the design restyles: components holding them are tagged. */
  kitOverrides?: KitOverride[];
  uiLibrary?: string;
}) {
  if (loading) {
    return (
      <div
        role="status"
        className="min-h-0 flex-1 overflow-hidden rounded-[14px] bg-muted-foreground p-4"
      >
        <span className="sr-only">Finding the components of this design…</span>
        <div className="grid grid-cols-3 gap-3" aria-hidden="true">
          {[true, false, false, false, false].map((wide, i) => (
            <div
              key={i}
              className={cn(
                "flex animate-pulse flex-col gap-2.5 rounded-[12px] border border-border bg-card p-3",
                wide && "col-span-2 row-span-2"
              )}
            >
              <div className={cn("w-full rounded-[8px] bg-muted", wide ? "h-[196px]" : "h-[80px]")} />
              <div className="h-4 w-2/3 rounded bg-muted" />
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (components.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center rounded-[14px] bg-muted-foreground p-4 text-sm text-white">
        No components found in this design.
      </div>
    );
  }
  return (
    <div className="min-h-0 flex-1 overflow-auto rounded-[14px] bg-muted-foreground p-4">
      <div className="grid grid-flow-dense grid-cols-3 gap-3">
        {components.map((component) => {
          const selected = component.id === selectedId;
          return (
            <button
              key={component.id}
              type="button"
              onClick={() => onSelect(component)}
              aria-pressed={selected}
              className={cn(
                "flex flex-col gap-2.5 rounded-[12px] bg-card p-3 text-left cursor-pointer",
                selected ? "border-2 border-brand-500" : "border border-border",
                component.wide && "col-span-2 row-span-2"
              )}
            >
              <div
                className={cn(
                  "relative w-full overflow-hidden rounded-[8px] border border-dashed border-border bg-card",
                  component.wide ? "h-[196px]" : "h-[80px]"
                )}
              >
                <ComponentPreview
                  title={`${component.name} preview`}
                  srcDoc={componentDocument(designHtml, component)}
                />
              </div>
              <div className="flex w-full items-center gap-2">
                <p className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                  {component.name}
                </p>
                <OffKitBadge
                  overrides={kitOverrides.filter((o) => component.html.includes(o.match))}
                  uiLibrary={uiLibrary}
                />
                <span className="shrink-0 rounded-[4px] bg-brand-500 px-1.5 py-px text-xs leading-4 text-white">
                  {component.type}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Chat                                                                */
/* ------------------------------------------------------------------ */

export interface ChatMessage {
  id: string;
  role: "ai" | "you";
  text: string;
  /** Bold first line of an AI reply (e.g. "Done in A v4"); `text` follows it. */
  title?: string;
  /** A caution under the reply, e.g. a change that leaves the UI kit. */
  warning?: { title: string; items: string[]; note?: string };
  elementKind?: string;
  pending?: boolean;
  /** Something went wrong: shown in the error color. */
  error?: boolean;
  /** Elapsed time: counts up while `endedAt` is unknown (server epoch ms). */
  timer?: { startedAt: number; endedAt?: number | null; offset?: number; label?: string };
  /** Steps behind the message (a build trace), under its text. */
  detail?: React.ReactNode;
  /** Follow-ups the designer can start from this message. */
  actions?: Array<{
    id: string;
    label: string;
    variant?: "outline" | "ghost";
    /** Usable while a generation runs (e.g. cancelling it). */
    whileBusy?: boolean;
  }>;
}

function AiMark() {
  return (
    <Image src="/brand/cyc-ai-mark.svg" alt="" width={20} height={20} className="shrink-0" />
  );
}

export function ChatPanel({
  messages,
  label,
  pins = [],
  activePinId = null,
  pickMode,
  onTogglePick,
  onFocusPin,
  onRemovePin,
  onSend,
  sending,
  disabled,
  onAction,
}: {
  messages: ChatMessage[];
  /** The design being refined: "A" or "B". */
  label: string;
  /** Comments pinned on the design, not sent yet. */
  pins?: PinnedComment[];
  activePinId?: string | null;
  pickMode: boolean;
  onTogglePick: () => void;
  onFocusPin?: (pinId: string) => void;
  onRemovePin?: (pinId: string) => void;
  /** Resolves true once sent, or with a message about the text typed. */
  onSend: (text: string) => Promise<boolean | string>;
  sending: boolean;
  disabled: boolean;
  onAction?: (actionId: string) => void;
}) {
  const [draft, setDraft] = React.useState("");
  const draftId = React.useId();
  // Kept with the pin count it was said for: adding or removing a comment
  // changes what would be sent, so the message no longer applies.
  const [draftError, setDraftError] = React.useState<{
    message: string;
    pinCount: number;
  } | null>(null);
  const error =
    draftError?.pinCount === pins.length ? draftError.message : undefined;
  const listRef = React.useRef<HTMLDivElement>(null);
  const isA = label === "A";

  React.useEffect(() => {
    // Scroll only the message list, never the page around it.
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages.length]);

  const send = async () => {
    const text = draft.trim();
    if (sending || disabled) return;
    if (!text && pins.length === 0) {
      setDraftError({
        message: "Type a change or add a comment on the design first.",
        pinCount: 0,
      });
      document.getElementById(draftId)?.focus();
      return;
    }
    setDraftError(null);
    const result = await onSend(text);
    if (result === true) {
      setDraft("");
    } else if (typeof result === "string") {
      setDraftError({ message: result, pinCount: pins.length });
      document.getElementById(draftId)?.focus();
    }
  };

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col gap-4">
      {/* Only the message list scrolls; messages sit at its bottom. */}
      <div ref={listRef} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto" aria-live="polite">
        <div className="mt-auto" aria-hidden="true" />
        {messages.map((m) =>
          m.role === "ai" ? (
            <div key={m.id} className="flex items-start gap-2">
              <AiMark />
              <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
                <div className="flex w-full min-w-0 items-start gap-2">
                  {m.pending ? (
                    // Live generation stage, shown like the generation trace.
                    <Trace className="min-w-0 flex-1">
                      <div>
                        <TraceLine status="running">
                          <TraceIcon>
                            <HugeIcon icon={Loading03Icon} size={16} className="animate-spin" />
                          </TraceIcon>
                          <TraceTitle>{m.text}</TraceTitle>
                        </TraceLine>
                      </div>
                    </Trace>
                  ) : (
                    <div
                      className={cn(
                        "flex min-w-0 flex-1 flex-col gap-1.5 text-sm leading-5",
                        m.error ? "text-destructive" : "text-foreground"
                      )}
                    >
                      {m.title && <p className="font-medium">{m.title}</p>}
                      {m.text && <ChatText text={m.text} listify={Boolean(m.title)} />}
                    </div>
                  )}
                  {m.timer && (
                    <span className="mt-0.5 flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                      {m.timer.label}
                      <Elapsed
                        since={m.timer.startedAt}
                        until={m.timer.endedAt}
                        offset={m.timer.offset}
                      />
                    </span>
                  )}
                </div>
                {m.warning && (
                  <div
                    role="note"
                    className="flex w-full min-w-0 gap-2 rounded-[10px] border border-amber-300 bg-amber-50 px-3 py-2 text-sm leading-5 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
                  >
                    <HugeIcon icon={Alert02Icon} size={16} className="mt-0.5 shrink-0" />
                    <div className="flex min-w-0 flex-col gap-1">
                      <p className="font-medium">{m.warning.title}</p>
                      <ul className="flex list-disc flex-col gap-0.5 pl-4">
                        {m.warning.items.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                      {m.warning.note && <p className="text-xs leading-4 opacity-80">{m.warning.note}</p>}
                    </div>
                  </div>
                )}
                {m.detail && <div className="w-full min-w-0">{m.detail}</div>}
                {m.actions && onAction && (
                  <div className="flex flex-wrap gap-2">
                    {m.actions.map((action) => (
                      <Button
                        key={action.id}
                        type="button"
                        variant={action.variant ?? "outline"}
                        size="sm"
                        disabled={sending || (disabled && !action.whileBusy)}
                        onClick={() => onAction(action.id)}
                        className="h-7 rounded-[10px] px-2.5 text-xs"
                      >
                        {action.label}
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div key={m.id} className="flex flex-col items-end gap-1">
              {m.elementKind && (
                <span className="rounded-[6px] border border-brand-500 bg-brand-50 px-[7px] py-[3px] text-sm leading-5 text-brand-700">
                  {m.elementKind}
                </span>
              )}
              <div className="w-[280px] max-w-full rounded-[10px] bg-primary-subtle px-3 py-2.5">
                <p className="whitespace-pre-line text-sm leading-5 text-foreground">{m.text}</p>
              </div>
            </div>
          )
        )}
      </div>

      <div className="flex flex-col gap-2">
        <div
          className={cn(
            "flex flex-col rounded-[10px]",
            isA ? "bg-design-a-subtle" : "bg-design-b-subtle"
          )}
        >
          <div className="flex items-center gap-2 px-3 py-2">
            <span
              className={cn("size-2 rounded-full", isA ? "bg-design-a" : "bg-design-b")}
              aria-hidden="true"
            />
            <p className={cn("text-sm leading-5", isA ? "text-design-a-text" : "text-design-b-text")}>
              Refining Design {label}
            </p>
          </div>
          <div
            className={cn(
              "flex flex-col gap-1.5 rounded-[10px] border border-border bg-background px-2.5 py-2",
              error && "border-destructive"
            )}
          >
            {pins.length > 0 && (
              <div className="mb-1 flex max-h-40 flex-col gap-1 overflow-y-auto border-b border-border/60 pb-1.5">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Comments on the design ({pins.length})
                </span>
                {pins.map((pin, idx) => (
                  <div
                    key={pin.id}
                    className={cn(
                      "flex items-start justify-between gap-2 rounded-[6px] px-2 py-1 text-xs",
                      pin.id === activePinId ? "bg-brand-500/10" : "bg-muted/50"
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => onFocusPin?.(pin.id)}
                      className="flex min-w-0 flex-1 cursor-pointer items-start gap-1.5 text-left"
                    >
                      <span className="flex size-4 shrink-0 items-center justify-center rounded-full rounded-bl-none bg-brand-500 text-[10px] font-semibold text-white">
                        {idx + 1}
                      </span>
                      <span className="min-w-0 break-words text-foreground">
                        <span className="mr-1 text-brand-500">{pin.element.kind}</span>
                        {pin.comment}
                      </span>
                    </button>
                    {onRemovePin && (
                      <button
                        type="button"
                        onClick={() => onRemovePin(pin.id)}
                        aria-label={`Delete comment ${idx + 1}`}
                        className="mt-0.5 shrink-0 cursor-pointer text-muted-foreground hover:text-foreground"
                      >
                        <HugeIcon icon={Cancel01Icon} size={12} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
            <textarea
              id={draftId}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${draftId}-error` : undefined}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                setDraftError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              rows={2}
              maxLength={2000}
              disabled={disabled}
              aria-label={`Ask for a change to ${label}`}
              placeholder={
                pins.length > 0
                  ? `Add an overall note, or send ${pins.length} comment${pins.length === 1 ? "" : "s"}…`
                  : `Ask for a change to ${label}…`
              }
              className="min-h-10 w-full resize-y bg-transparent text-sm leading-5 text-foreground outline-none placeholder:text-muted-foreground disabled:opacity-60"
            />
          </div>
        </div>
        <FieldError id={draftId} error={error} />
        <div className="flex items-center justify-between">
          <Button
            type="button"
            variant="secondary"
            size="icon"
            onClick={onTogglePick}
            aria-pressed={pickMode}
            aria-label={pickMode ? "Stop commenting" : "Add a comment on the design"}
            title={pickMode ? "Stop commenting (Esc)" : "Add a comment on the design"}
            className={cn("size-8 rounded-[10px]", pickMode && "bg-brand-500/10 text-brand-500 ring-2 ring-brand-500")}
          >
            <HugeIcon icon={CommentAdd01Icon} size={16} />
          </Button>
          <Button
            type="button"
            size={pins.length > 0 ? "sm" : "icon"}
            onClick={() => void send()}
            disabled={sending || disabled}
            aria-label={pins.length > 0 ? `Send ${pins.length} comment${pins.length === 1 ? "" : "s"}` : "Send"}
            className={cn(
              "h-8 rounded-[10px] bg-primary-subtle text-primary-text hover:bg-primary-subtle/80",
              pins.length > 0 ? "px-3 text-xs font-medium gap-1.5" : "w-8"
            )}
          >
            {pins.length > 0 && <span>Send ({pins.length})</span>}
            <HugeIcon icon={sending ? Loading03Icon : ArrowUp02Icon} size={16} className={cn(sending && "animate-spin")} />
          </Button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Versions                                                            */
/* ------------------------------------------------------------------ */

export function VersionsPanel({
  versions,
  summaries,
  previewedId,
  restoringId,
  onPreview,
  onRestore,
}: {
  /** Newest first. */
  versions: DesignVersion[];
  summaries: Record<string, string>;
  previewedId: string | null;
  restoringId: string | null;
  onPreview: (version: DesignVersion) => void;
  onRestore: (version: DesignVersion) => void;
}) {
  return (
    <div className="flex min-h-0 w-full flex-1 flex-col gap-3 overflow-y-auto">
      <p className="text-sm leading-5 text-muted-foreground">
        Every change saves a new version. Restoring makes a new one, so nothing is lost.
      </p>
      {versions.map((version) => (
        <div
          key={version.variant.id}
          className={cn(
            "flex items-center gap-2.5 rounded-[10px] border px-3 py-2.5",
            previewedId === version.variant.id ? "border-brand-500" : "border-border"
          )}
        >
          <button
            type="button"
            onClick={() => onPreview(version)}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-muted text-sm text-muted-foreground">
              {version.label}
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="flex items-center gap-1.5 text-sm font-medium leading-5 text-card-foreground">
                {versionName(version)}
                {version.isCurrent && " (current)"}
                <OffKitBadge overrides={version.variant.kitOverrides} uiLibrary={version.variant.uiLibrary} />
              </span>
              <span className="text-sm leading-5 text-muted-foreground">
                <span className="line-clamp-2">{summaries[version.variant.id]}</span>
                <span>{timeAgo(version.variant.createdAt)}</span>
              </span>
            </span>
          </button>
          {!version.isCurrent && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onRestore(version)}
              disabled={restoringId !== null}
              className="h-7 rounded-[10px] px-2.5 text-xs"
            >
              {restoringId === version.variant.id ? "Restoring…" : "Restore"}
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}
