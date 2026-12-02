"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { HugeIcon } from "@/components/ui/huge-icon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ArrowDown01Icon,
  ArrowLeft02Icon,
  ArrowRight02Icon,
  Delete02Icon,
  Loading03Icon,
  RefreshIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { cn } from "@/lib/utils";
import { frameDocument } from "./design-document";
import {
  connectDesignFrame,
  DESIGN_FRAME_SANDBOX,
  type DesignFrameConnection,
  type FrameAnchor,
  type FrameMessage,
} from "./design-frame";
import type { PickedElement, PinAnchor } from "./versions";

export interface DevicePreset {
  id: string;
  name: string;
  width: number;
  height: number;
}

export const RESPONSIVE = "responsive";
export const CUSTOM = "custom";

const PRESET_GROUPS: Array<{ label: string; presets: DevicePreset[] }> = [
  {
    label: "Desktop",
    presets: [
      { id: "desktop", name: "Desktop", width: 1440, height: 900 },
      { id: "laptop", name: "Laptop", width: 1280, height: 800 },
      { id: "full-hd", name: "Full HD", width: 1920, height: 1080 },
    ],
  },
  {
    label: "Tablet",
    presets: [
      { id: "ipad-air", name: "iPad Air", width: 820, height: 1180 },
      { id: "ipad-mini", name: "iPad mini", width: 768, height: 1024 },
    ],
  },
  {
    label: "Mobile",
    presets: [
      { id: "iphone-15-pro", name: "iPhone 15 Pro", width: 393, height: 852 },
      { id: "iphone-se", name: "iPhone SE", width: 375, height: 667 },
      { id: "pixel-8", name: "Pixel 8", width: 412, height: 915 },
      { id: "galaxy-s24", name: "Galaxy S24", width: 360, height: 780 },
    ],
  },
];

export const MOBILE_PRESET = "iphone-15-pro";
const ALL_PRESETS = PRESET_GROUPS.flatMap((g) => g.presets);
/** Width a responsive preview is laid out at before it is fitted. */
const RESPONSIVE_WIDTH = 1280;
const ZOOMS = [0.5, 0.75, 1];
const VIEWPORT_PADDING = 40;

export interface ViewportState {
  presetId: string;
  /** Used for CUSTOM; presets carry their own size. */
  width: number;
  height: number;
  zoom: "fit" | number;
}

export const DEFAULT_VIEWPORT: ViewportState = {
  presetId: RESPONSIVE,
  width: RESPONSIVE_WIDTH,
  height: 800,
  zoom: "fit",
};

export function isMobileViewport(viewport: ViewportState): boolean {
  const preset = ALL_PRESETS.find((p) => p.id === viewport.presetId);
  return (preset?.width ?? viewport.width) < 600;
}

export interface Selection {
  kind: string;
  /** In the design's CSS pixels, relative to the frame. */
  rect: { x: number; y: number; width: number; height: number };
}

/** A comment pin drawn on the design, Figma style. */
export interface CanvasPin {
  id: string;
  /** 1-based number shown in the marker. */
  number: number;
  kind: string;
  comment: string;
  anchor: PinAnchor;
  /** Set once the pin was sent: "Applied in A v2", "Sending…". */
  resolvedLabel?: string;
}

/** A pin being written: the element was clicked, the comment not saved yet. */
export interface DraftPin {
  kind: string;
  anchor: PinAnchor;
}

interface PinPosition {
  /** The pin point, in the design's CSS pixels relative to the frame. */
  x: number;
  y: number;
  rect: Selection["rect"];
}

interface PreviewCanvasProps {
  html: string;
  /** Changes when another version is shown. */
  documentKey: string;
  viewport: ViewportState;
  onViewportChange: (next: ViewportState) => void;
  /** Comment mode: a click on the design drops a pin instead of interacting. */
  pickMode: boolean;
  onPick: (element: PickedElement, anchor: PinAnchor) => void;
  pins: CanvasPin[];
  draft: DraftPin | null;
  activePinId: string | null;
  onSaveDraft: (comment: string) => void;
  onCancelDraft: () => void;
  onActivatePin: (pinId: string | null) => void;
  onRemovePin: (pinId: string) => void;
  canGoBack: boolean;
  canGoForward: boolean;
  onBack: () => void;
  onForward: () => void;
}

function IconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="size-8 rounded-[10px] text-foreground"
    >
      {children}
    </Button>
  );
}

function NumberField({
  label,
  value,
  onCommit,
}: {
  label: string;
  value: number;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = React.useState<string | null>(null);
  const commit = () => {
    const n = Number(draft);
    if (draft !== null && Number.isFinite(n) && n >= 200 && n <= 4000) onCommit(Math.round(n));
    setDraft(null);
  };
  return (
    <input
      aria-label={label}
      inputMode="numeric"
      value={draft ?? String(value)}
      onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        if (e.key === "Escape") setDraft(null);
      }}
      className="h-8 w-[72px] rounded-[10px] border border-border bg-background px-2.5 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
    />
  );
}

const POPOVER_WIDTH = 260;

/** Left offset of a popover next to a pin, flipped when it would overflow. */
function popoverLeft(left: number, frameWidth: number): number {
  return left + 16 + POPOVER_WIDTH > frameWidth ? -POPOVER_WIDTH - 8 : 16;
}

function PinBubble({
  label,
  resolved,
  active,
}: {
  label: React.ReactNode;
  resolved?: boolean;
  active?: boolean;
}) {
  return (
    <span
      className={cn(
        "flex size-6 items-center justify-center rounded-full rounded-bl-none border-2 border-white text-[11px] font-semibold shadow-md",
        resolved ? "bg-muted text-muted-foreground" : "bg-brand-500 text-white",
        active && "ring-2 ring-brand-500/40"
      )}
    >
      {label}
    </span>
  );
}

function PinMarker({
  pin,
  left,
  top,
  active,
  frameWidth,
  onToggle,
  onRemove,
}: {
  pin: CanvasPin;
  left: number;
  top: number;
  active: boolean;
  frameWidth: number;
  onToggle: () => void;
  onRemove: () => void;
}) {
  const resolved = Boolean(pin.resolvedLabel);
  return (
    <div data-pin-ui className="pointer-events-auto absolute" style={{ left, top: top - 24 }}>
      <button
        type="button"
        onClick={onToggle}
        aria-label={`Comment ${pin.number}: ${pin.comment}`}
        aria-expanded={active}
        className="cursor-pointer"
      >
        <PinBubble label={resolved ? <HugeIcon icon={Tick02Icon} size={12} /> : pin.number} resolved={resolved} active={active} />
      </button>
      {active && (
        <div
          role="dialog"
          aria-label={`Comment ${pin.number}`}
          className="absolute top-0 z-10 flex flex-col gap-2 rounded-[10px] border border-border bg-popover p-3 text-popover-foreground shadow-lg"
          style={{ width: POPOVER_WIDTH, left: popoverLeft(left, frameWidth) }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="rounded-[6px] border border-brand-500 px-1.5 text-xs leading-5 text-brand-500">
              {pin.kind}
            </span>
            {pin.resolvedLabel ? (
              <span className="text-xs text-muted-foreground">{pin.resolvedLabel}</span>
            ) : (
              <button
                type="button"
                onClick={onRemove}
                aria-label={`Delete comment ${pin.number}`}
                className="cursor-pointer text-muted-foreground hover:text-destructive"
              >
                <HugeIcon icon={Delete02Icon} size={14} />
              </button>
            )}
          </div>
          <p className="whitespace-pre-line text-sm leading-5">{pin.comment}</p>
        </div>
      )}
    </div>
  );
}

function DraftComposer({
  number,
  left,
  top,
  frameWidth,
  onSave,
  onCancel,
}: {
  number: number;
  left: number;
  top: number;
  frameWidth: number;
  onSave: (comment: string) => void;
  onCancel: () => void;
}) {
  const [text, setText] = React.useState("");
  const save = () => {
    if (text.trim()) onSave(text.trim());
  };
  return (
    <div data-pin-ui className="pointer-events-auto absolute" style={{ left, top: top - 24 }}>
      <PinBubble label={number} active />
      <div
        role="dialog"
        aria-label="New comment"
        className="absolute top-0 z-10 flex flex-col gap-2 rounded-[10px] border border-border bg-popover p-2 shadow-lg"
        style={{ width: POPOVER_WIDTH, left: popoverLeft(left, frameWidth) }}
      >
        <textarea
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              save();
            }
            if (e.key === "Escape") onCancel();
          }}
          rows={2}
          maxLength={1000}
          placeholder="What should change here?"
          aria-label="Comment"
          className="min-h-14 w-full resize-none rounded-[6px] bg-transparent px-1 text-sm leading-5 text-foreground outline-none placeholder:text-muted-foreground"
        />
        <div className="flex justify-end gap-1.5">
          <Button type="button" size="sm" variant="ghost" onClick={onCancel} className="h-7 rounded-[8px] px-2 text-xs">
            Cancel
          </Button>
          <Button type="button" size="sm" onClick={save} disabled={!text.trim()} className="h-7 rounded-[8px] px-2.5 text-xs">
            Comment
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * A browser-like frame around a generated design: device presets, size,
 * zoom, reload and resize handles. The design is an interactive prototype
 * running in a sandboxed iframe with `allow-scripts` but never
 * `allow-same-origin` (see `design-frame.ts`): it works like the real product,
 * and comment mode reaches its DOM only through the injected picker.
 */
export function PreviewCanvas({
  html,
  documentKey,
  viewport,
  onViewportChange,
  pickMode,
  onPick,
  pins,
  draft,
  activePinId,
  onSaveDraft,
  onCancelDraft,
  onActivatePin,
  onRemovePin,
  canGoBack,
  canGoForward,
  onBack,
  onForward,
}: PreviewCanvasProps) {
  // Links stay inside the design; the CSP and comment picker go in front.
  const previewHtml = React.useMemo(() => frameDocument(html), [html]);
  const areaRef = React.useRef<HTMLDivElement>(null);
  const iframeRef = React.useRef<HTMLIFrameElement>(null);
  const [area, setArea] = React.useState({ width: 0, height: 0 });
  const [reloads, setReloads] = React.useState(0);
  /** The last document whose frame finished loading (see `loading`). */
  const [shownKey, setShownKey] = React.useState<string | null>(null);
  const [hover, setHover] = React.useState<Selection | null>(null);
  const [dragging, setDragging] = React.useState(false);
  /** The design stopped answering (endless loop) or navigated its frame away. */
  const [frameProblem, setFrameProblem] = React.useState<"stalled" | "navigated" | null>(null);

  React.useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      setArea({
        width: Math.max(0, entry.contentRect.width - VIEWPORT_PADDING * 2),
        height: Math.max(0, entry.contentRect.height - VIEWPORT_PADDING * 2),
      });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const preset = ALL_PRESETS.find((p) => p.id === viewport.presetId);
  const responsive = viewport.presetId === RESPONSIVE;
  const width = preset?.width ?? (responsive ? RESPONSIVE_WIDTH : viewport.width);
  const responsiveHeight =
    area.width > 0 ? Math.round((area.height / area.width) * RESPONSIVE_WIDTH) : viewport.height;
  const height = preset?.height ?? (responsive ? Math.max(320, responsiveHeight) : viewport.height);
  const fit = area.width > 0 ? Math.min(area.width / width, area.height / height, 1) : 1;
  const scale = viewport.zoom === "fit" ? fit : viewport.zoom;
  const presetName = preset?.name ?? (responsive ? "Responsive" : "Custom");

  const setSize = (next: Partial<Pick<ViewportState, "width" | "height">>) =>
    onViewportChange({ ...viewport, presetId: CUSTOM, width, height, ...next });

  // The design runs in an opaque origin: this page never touches its DOM.
  // The picker inside reports clicks and pin positions over a private port.
  const connection = React.useRef<DesignFrameConnection | null>(null);
  /** The document the port was handed to; a second load of it is a navigation. */
  const loadedKey = React.useRef<string | null>(null);
  const pickModeRef = React.useRef(pickMode);
  const onPickRef = React.useRef(onPick);
  React.useEffect(() => {
    pickModeRef.current = pickMode;
    onPickRef.current = onPick;
    // The hover box only draws in pick mode, so a stale one never shows.
    connection.current?.setComment(pickMode);
  }, [pickMode, onPick]);

  // An open pin popover closes on any click outside it: on this page, or
  // inside the design (iframe clicks never reach this document).
  const activePinRef = React.useRef(activePinId);
  const onActivatePinRef = React.useRef(onActivatePin);
  React.useEffect(() => {
    activePinRef.current = activePinId;
    onActivatePinRef.current = onActivatePin;
  }, [activePinId, onActivatePin]);
  React.useEffect(() => {
    if (!activePinId) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (target?.closest?.("[data-pin-ui]")) return;
      onActivatePin(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [activePinId, onActivatePin]);

  const [positions, setPositions] = React.useState<Record<string, PinPosition>>({});
  const anchors = React.useMemo<FrameAnchor[]>(() => {
    const list: FrameAnchor[] = pins.map((p) => ({ id: p.id, ...p.anchor }));
    if (draft) list.push({ id: "draft", ...draft.anchor });
    return list;
  }, [pins, draft]);
  const anchorsRef = React.useRef(anchors);

  // The picker measures pins itself and reports when they move (scroll,
  // resize, a view change in the prototype, animation).
  React.useEffect(() => {
    anchorsRef.current = anchors;
    connection.current?.setAnchors(anchors);
  }, [anchors]);

  const handleFrameMessage = React.useCallback((message: FrameMessage) => {
    switch (message.type) {
      case "ready":
        connection.current?.setComment(pickModeRef.current);
        connection.current?.setAnchors(anchorsRef.current);
        break;
      case "pointerdown":
        // An open pin popover closes on a click inside the design too.
        if (activePinRef.current) onActivatePinRef.current(null);
        break;
      case "hover":
        setHover(pickModeRef.current ? message.hover : null);
        break;
      case "pick":
        if (!pickModeRef.current) break;
        setHover(null);
        onPickRef.current(message.element, message.anchor);
        break;
      case "positions":
        setPositions(message.positions);
        break;
    }
  }, []);

  const frameKey = `${documentKey}-${reloads}`;
  /** The document shown now is still loading: a spinner covers the blank frame. */
  const loading = shownKey !== frameKey;

  const attachDocument = React.useCallback(() => {
    const frame = iframeRef.current;
    if (!frame) return;
    const key = frame.getAttribute("data-frame-key");
    connection.current?.close();
    connection.current = null;
    setPositions({});
    setHover(null);
    // A second load of the same document is the design navigating its own
    // frame (possibly to another site): that page never gets a port.
    if (loadedKey.current === key) {
      setFrameProblem("navigated");
      return;
    }
    loadedKey.current = key;
    setFrameProblem(null);
    connection.current = connectDesignFrame(frame, handleFrameMessage, (stalled) =>
      setFrameProblem((now) => (stalled ? "stalled" : now === "stalled" ? null : now))
    );
  }, [handleFrameMessage]);

  // Leaving the page (or showing another version): no port left open.
  React.useEffect(
    () => () => {
      connection.current?.close();
      connection.current = null;
    },
    [frameKey]
  );

  const startResize = (edge: "right" | "bottom" | "corner") => (e: React.PointerEvent) => {
    e.preventDefault();
    const start = { x: e.clientX, y: e.clientY, width, height };
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    setDragging(true);
    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - start.x) / scale;
      const dy = (ev.clientY - start.y) / scale;
      onViewportChange({
        ...viewport,
        presetId: CUSTOM,
        width: edge === "bottom" ? start.width : Math.round(Math.max(240, start.width + dx)),
        height: edge === "right" ? start.height : Math.round(Math.max(240, start.height + dy)),
      });
    };
    const up = () => {
      setDragging(false);
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", up);
    };
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", up);
  };

  const box = (s: Selection) => ({
    left: s.rect.x * scale,
    top: s.rect.y * scale,
    width: s.rect.width * scale,
    height: s.rect.height * scale,
  });

  return (
    <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col rounded-[14px] border border-border bg-card">
      {/* Device toolbar */}
      {/* Scrolls sideways when the live view is narrow instead of widening the page. */}
      <div className="flex min-w-0 items-center gap-2 overflow-x-auto border-b border-border px-3 py-2 [&>*]:shrink-0">
        <IconButton label="Older version" onClick={onBack} disabled={!canGoBack}>
          <HugeIcon icon={ArrowLeft02Icon} size={16} />
        </IconButton>
        <IconButton label="Newer version" onClick={onForward} disabled={!canGoForward}>
          <HugeIcon icon={ArrowRight02Icon} size={16} />
        </IconButton>
        <div className="h-5 w-px bg-border" aria-hidden="true" />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex h-8 w-[136px] items-center gap-2 rounded-[10px] border border-border bg-background px-2.5 text-sm text-foreground shadow-xs cursor-pointer"
            >
              <span className="flex-1 truncate text-left">{presetName}</span>
              <HugeIcon icon={ArrowDown01Icon} size={16} className="text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-[184px]">
            <DropdownMenuItem onSelect={() => onViewportChange({ ...viewport, presetId: RESPONSIVE })}>
              <span className="flex-1">Responsive</span>
              {responsive ? (
                <HugeIcon icon={Tick02Icon} size={14} />
              ) : (
                <span className="font-mono text-xs text-muted-foreground">Fit to window</span>
              )}
            </DropdownMenuItem>
            {PRESET_GROUPS.map((group) => (
              <React.Fragment key={group.label}>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                  {group.label}
                </DropdownMenuLabel>
                <DropdownMenuGroup>
                  {group.presets.map((p) => (
                    <DropdownMenuItem
                      key={p.id}
                      onSelect={() => onViewportChange({ ...viewport, presetId: p.id })}
                    >
                      <span className="flex-1">{p.name}</span>
                      {viewport.presetId === p.id ? (
                        <HugeIcon icon={Tick02Icon} size={14} />
                      ) : (
                        <span className="font-mono text-xs text-muted-foreground">
                          {p.width} × {p.height}
                        </span>
                      )}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuGroup>
              </React.Fragment>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <NumberField label="Width" value={width} onCommit={(w) => setSize({ width: w })} />
        <span className="text-sm text-muted-foreground" aria-hidden="true">×</span>
        <NumberField label="Height" value={height} onCommit={(h) => setSize({ height: h })} />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex h-8 w-[112px] items-center gap-2 rounded-[10px] border border-border bg-background px-2.5 text-sm text-foreground shadow-xs cursor-pointer"
            >
              <span className="flex-1 truncate text-left">
                {viewport.zoom === "fit"
                  ? `Fit (${Math.round(fit * 100)}%)`
                  : `${Math.round(viewport.zoom * 100)}%`}
              </span>
              <HugeIcon icon={ArrowDown01Icon} size={16} className="text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem onSelect={() => onViewportChange({ ...viewport, zoom: "fit" })}>
              Fit to window
            </DropdownMenuItem>
            {ZOOMS.map((z) => (
              <DropdownMenuItem key={z} onSelect={() => onViewportChange({ ...viewport, zoom: z })}>
                {Math.round(z * 100)}%
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <div className="flex-1" />
        <IconButton label="Reload preview" onClick={() => setReloads((n) => n + 1)}>
          <HugeIcon icon={RefreshIcon} size={16} />
        </IconButton>
      </div>

      {/* Viewport */}
      <div
        ref={areaRef}
        className="flex min-h-0 flex-1 overflow-auto rounded-b-[14px] bg-muted-foreground p-10"
      >
        <div className="m-auto flex items-end bg-black/50">
          <div className="flex flex-col items-center">
            <div
              className="relative overflow-hidden bg-background"
              style={{ width: width * scale, height: height * scale }}
            >
              <iframe
                // A new document per version and reload.
                key={frameKey}
                data-frame-key={frameKey}
                ref={iframeRef}
                title="Design preview"
                srcDoc={previewHtml}
                // Opaque origin: scripts run, but never with `allow-same-origin`.
                sandbox={DESIGN_FRAME_SANDBOX}
                onLoad={() => {
                  setShownKey(frameKey);
                  attachDocument();
                }}
                className={cn(
                  "absolute left-0 top-0 origin-top-left border-0 bg-white",
                  dragging && "pointer-events-none"
                )}
                style={{ width, height, transform: `scale(${scale})` }}
              />
              {loading && (
                <div
                  role="status"
                  className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-background text-sm text-muted-foreground"
                >
                  <HugeIcon icon={Loading03Icon} size={20} className="animate-spin" />
                  Loading preview…
                </div>
              )}
              {frameProblem && (
                <div
                  role="alert"
                  className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-background/90 p-6 text-center"
                >
                  <p className="max-w-[320px] text-sm leading-5 text-foreground">
                    {frameProblem === "stalled"
                      ? "This prototype stopped responding."
                      : "This prototype left its page."}{" "}
                    Reload it to start again.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setReloads((n) => n + 1)}
                    className="h-8 rounded-[10px] px-3"
                  >
                    Reload preview
                  </Button>
                </div>
              )}
              {pickMode && hover && (
                <div
                  className="pointer-events-none absolute rounded-[2px] border border-brand-500 bg-brand-500/10"
                  style={box(hover)}
                  aria-hidden="true"
                />
              )}
              {/* Outline of the pin being written, or the focused pin. */}
              {(() => {
                const focus = draft ? positions.draft : activePinId ? positions[activePinId] : undefined;
                const kind = draft?.kind ?? pins.find((p) => p.id === activePinId)?.kind;
                if (!focus) return null;
                return (
                  <div
                    className="pointer-events-none absolute rounded-[4px] border-2 border-brand-500"
                    style={box({ kind: kind ?? "", rect: focus.rect })}
                    aria-hidden="true"
                  >
                    {kind && (
                      <span className="absolute -top-[18px] left-0 rounded-[3px] bg-brand-500 px-1 text-[10px] leading-4 text-white">
                        {kind}
                      </span>
                    )}
                  </div>
                );
              })()}

              {/* Pin markers */}
              <div className="pointer-events-none absolute inset-0 overflow-hidden">
                {pins.map((pin) => {
                  const pos = positions[pin.id];
                  if (!pos) return null;
                  const active = pin.id === activePinId;
                  return (
                    <PinMarker
                      key={pin.id}
                      pin={pin}
                      left={pos.x * scale}
                      top={pos.y * scale}
                      active={active}
                      frameWidth={width * scale}
                      onToggle={() => onActivatePin(active ? null : pin.id)}
                      onRemove={() => onRemovePin(pin.id)}
                    />
                  );
                })}
                {draft && positions.draft && (
                  <DraftComposer
                    key={`${draft.anchor.path}-${draft.anchor.x}-${draft.anchor.y}`}
                    number={pins.filter((p) => !p.resolvedLabel).length + 1}
                    left={positions.draft.x * scale}
                    top={positions.draft.y * scale}
                    frameWidth={width * scale}
                    onSave={onSaveDraft}
                    onCancel={onCancelDraft}
                  />
                )}
              </div>
            </div>
            <div className="flex w-full justify-center p-[3px]">
              <div
                role="separator"
                aria-label="Resize height"
                onPointerDown={startResize("bottom")}
                className="h-1.5 w-10 cursor-ns-resize rounded-[3px] bg-neutral-400"
              />
            </div>
          </div>
          <div className="flex flex-col items-center justify-between self-stretch">
            <div className="size-3" />
            <div className="flex h-10 w-1.5 items-center justify-center px-[3px]">
              <div
                role="separator"
                aria-label="Resize width"
                onPointerDown={startResize("right")}
                className="h-10 w-1.5 cursor-ew-resize rounded-[3px] bg-neutral-400"
              />
            </div>
            <div
              role="separator"
              aria-label="Resize"
              onPointerDown={startResize("corner")}
              className="size-3 cursor-nwse-resize"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
