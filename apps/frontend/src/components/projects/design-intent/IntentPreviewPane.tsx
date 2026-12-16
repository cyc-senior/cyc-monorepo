"use client";

import * as React from "react";
import {
  ComputerIcon,
  SmartPhone01Icon,
  Tablet01Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { HugeIcon } from "@/components/ui/huge-icon";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { previewSrcDoc } from "@/lib/design-system-client";

const WIDTHS = [
  { id: "desktop", label: "Desktop", icon: ComputerIcon, width: "100%" },
  { id: "tablet", label: "Tablet", icon: Tablet01Icon, width: "768px" },
  { id: "mobile", label: "Mobile", icon: SmartPhone01Icon, width: "390px" },
] as const;

type WidthId = (typeof WIDTHS)[number]["id"];

/** A tile of the preview document to bring into view; `seq` repeats a request. */
export interface TileFocus {
  tile: string;
  seq: number;
}

/** Space kept above a tile the preview scrolls to. */
const TILE_MARGIN = 12;

function scrollToTile(frame: HTMLIFrameElement | null, tile: string, smooth: boolean) {
  const view = frame?.contentWindow;
  const element = frame?.contentDocument?.querySelector(`[data-tile="${tile}"]`);
  if (!view || !element) return;
  // Scrolls the frame's own window: `scrollIntoView` would also scroll the app around it.
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  view.scrollTo({
    top: element.getBoundingClientRect().top + view.scrollY - TILE_MARGIN,
    behavior: smooth && !reduced ? "smooth" : "auto",
  });
}

export interface IntentPreviewPaneProps {
  /** The latest preview document, or null before the first one arrives. */
  html: string | null;
  /** A newer preview is on its way. */
  updating: boolean;
  /** The last request for a preview failed. */
  failed: boolean;
  focus: TileFocus | null;
}

/**
 * The design system of the intent being edited, at full size. A new document
 * loads in a second frame behind the current one and takes its place once it
 * has rendered, so changes don't flash and the scroll position is kept.
 */
export function IntentPreviewPane({ html, updating, failed, focus }: IntentPreviewPaneProps) {
  const [width, setWidth] = React.useState<WidthId>("desktop");

  const frames = React.useRef<Array<HTMLIFrameElement | null>>([null, null]);
  const [docs, setDocs] = React.useState<[string | null, string | null]>([null, null]);
  /** The frame on screen, or null until the first document has loaded. */
  const [front, setFront] = React.useState<0 | 1 | null>(null);
  /** The frame a new document is loading in. */
  const [loading, setLoading] = React.useState<0 | 1 | null>(null);

  const [seenHtml, setSeenHtml] = React.useState<string | null>(null);
  if (html !== null && html !== seenHtml) {
    setSeenHtml(html);
    const slot = front === 0 ? 1 : 0;
    setLoading(slot);
    const doc = previewSrcDoc(html);
    setDocs(slot === 0 ? [doc, docs[1]] : [docs[0], doc]);
  }

  /** The newest scroll request, until the frame on screen has followed it. */
  const pending = React.useRef<TileFocus | null>(null);
  React.useEffect(() => {
    if (!focus) return;
    pending.current = focus;
    if (front !== null) scrollToTile(frames.current[front], focus.tile, true);
    // Only a new request scrolls; a swap of frames is handled when it loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  const onLoad = (slot: 0 | 1) => {
    if (slot !== loading) return;
    const next = frames.current[slot];
    const previous = front === null ? null : frames.current[front];
    const top = previous?.contentWindow?.scrollY ?? 0;
    next?.contentWindow?.scrollTo({ top, behavior: "auto" });
    if (pending.current) {
      scrollToTile(next, pending.current.tile, false);
      pending.current = null;
    }
    setFront(slot);
    setLoading(null);
  };

  const frameWidth = WIDTHS.find((option) => option.id === width)?.width;

  return (
    <section
      aria-label="Design system preview"
      className="flex h-full min-h-0 min-w-0 flex-col gap-3 overflow-hidden bg-background p-4"
    >
      <div className="flex shrink-0 items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Preview width"
          className="flex items-center gap-1 rounded-[10px] border border-border bg-card p-1"
        >
          {WIDTHS.map((option) => (
            <Button
              key={option.id}
              type="button"
              variant="ghost"
              size="sm"
              aria-pressed={width === option.id}
              aria-label={option.label}
              onClick={() => setWidth(option.id)}
              className={cn(
                "h-7 cursor-pointer gap-1.5 rounded-[7px] px-2 text-xs font-medium",
                width === option.id ? "bg-muted text-foreground" : "text-muted-foreground"
              )}
            >
              <HugeIcon icon={option.icon} size={16} />
              <span className="hidden xl:inline">{option.label}</span>
            </Button>
          ))}
        </div>
        <p role="status" className="min-w-0 truncate text-xs text-muted-foreground">
          {!failed && (updating || loading !== null) && front !== null ? "Updating" : ""}
        </p>
      </div>

      {failed && (
        <p
          role="alert"
          className="shrink-0 rounded-[10px] border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground"
        >
          The preview couldn&apos;t update. You can keep editing and save the design intent.
        </p>
      )}

      <div className="relative min-h-0 flex-1 overflow-hidden rounded-[14px] border border-border bg-muted/30">
        {front === null && !failed && <Skeleton className="absolute inset-0" />}
        {([0, 1] as const).map((slot) =>
          docs[slot] === null ? null : (
            <iframe
              key={slot}
              ref={(element) => {
                frames.current[slot] = element;
              }}
              title="Design system preview"
              // Same origin so this page can scroll it to a tile; no scripts.
              sandbox="allow-same-origin"
              srcDoc={docs[slot] ?? undefined}
              onLoad={() => onLoad(slot)}
              aria-hidden={slot !== front}
              tabIndex={slot === front ? 0 : -1}
              className={cn(
                "absolute inset-y-0 left-1/2 h-full max-w-full -translate-x-1/2 border-0 bg-white",
                slot !== front && "invisible"
              )}
              style={{ width: frameWidth }}
            />
          )
        )}
      </div>
    </section>
  );
}
