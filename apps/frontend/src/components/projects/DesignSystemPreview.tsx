"use client";

import * as React from "react";
import Link from "next/link";
import {
  ComputerIcon,
  PencilEdit02Icon,
  SmartPhone01Icon,
  Tablet01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { HugeIcon } from "@/components/ui/huge-icon";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  getDesignSystemPreview,
  previewSrcDoc,
} from "@/lib/design-system-client";

const WIDTHS = [
  { id: "desktop", label: "Desktop", icon: ComputerIcon, width: "100%" },
  { id: "tablet", label: "Tablet", icon: Tablet01Icon, width: "768px" },
  { id: "mobile", label: "Mobile", icon: SmartPhone01Icon, width: "390px" },
] as const;

type WidthId = (typeof WIDTHS)[number]["id"];

type State =
  | { status: "loading" }
  | { status: "ready"; html: string }
  | { status: "missing" }
  | { status: "failed" };

export interface DesignSystemPreviewProps {
  projectId: string;
  /** Where "Edit design intent" goes. */
  editHref: string;
  /** Label of the primary button, which opens the project page. */
  doneLabel: string;
}

/**
 * The project's saved design system, shown as a page of real components: its
 * colours, fonts and icons on the UI kit every generated design uses.
 */
export function DesignSystemPreview({ projectId, editHref, doneLabel }: DesignSystemPreviewProps) {
  const [state, setState] = React.useState<State>({ status: "loading" });
  const [attempt, setAttempt] = React.useState(0);
  const [width, setWidth] = React.useState<WidthId>("desktop");

  React.useEffect(() => {
    let current = true;
    getDesignSystemPreview(projectId)
      .then((preview) => {
        if (current) setState({ status: "ready", html: preview.html });
      })
      .catch((error: unknown) => {
        if (!current) return;
        const status = (error as { response?: { status?: number } }).response?.status;
        setState({ status: status === 404 ? "missing" : "failed" });
      });
    return () => {
      current = false;
    };
  }, [projectId, attempt]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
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
              onClick={() => setWidth(option.id)}
              className={cn(
                "h-7 cursor-pointer gap-1.5 rounded-[7px] px-2.5 text-xs font-medium",
                width === option.id ? "bg-muted text-foreground" : "text-muted-foreground"
              )}
            >
              <HugeIcon icon={option.icon} size={16} />
              <span>{option.label}</span>
            </Button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            asChild
            className="h-8 cursor-pointer gap-2 rounded-[10px] border-border px-3 text-sm font-medium hover:bg-muted"
          >
            <Link href={editHref}>
              <HugeIcon icon={PencilEdit02Icon} size={16} />
              <span>Edit design intent</span>
            </Link>
          </Button>
          <Button
            asChild
            className="h-8 cursor-pointer gap-2 rounded-[10px] bg-primary px-3.5 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
          >
            <Link href={`/projects/${projectId}`}>
              <span>{doneLabel}</span>
              <HugeIcon icon={Tick02Icon} size={16} />
            </Link>
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-[14px] border border-border bg-muted/30">
        {state.status === "ready" && (
          <iframe
            title="Design system preview"
            sandbox=""
            srcDoc={previewSrcDoc(state.html)}
            className="mx-auto block h-[max(520px,calc(100dvh-300px))] max-w-full border-0 bg-white transition-[width] duration-200 motion-reduce:transition-none"
            style={{ width: WIDTHS.find((option) => option.id === width)?.width }}
          />
        )}
        {state.status === "loading" && <Skeleton className="h-[520px] w-full" />}
        {state.status === "missing" && (
          <div className="flex h-[320px] flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="text-sm text-muted-foreground">
              This project has no design intent yet. Fill it in to see its design system.
            </p>
            <Button variant="outline" asChild className="h-8 rounded-[10px] px-3 text-sm">
              <Link href={editHref}>Fill in the design intent</Link>
            </Button>
          </div>
        )}
        {state.status === "failed" && (
          <div className="flex h-[320px] flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="text-sm text-muted-foreground">The preview couldn&apos;t load.</p>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setState({ status: "loading" });
                setAttempt((n) => n + 1);
              }}
              className="h-8 cursor-pointer rounded-[10px] px-3 text-sm"
            >
              Try again
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
