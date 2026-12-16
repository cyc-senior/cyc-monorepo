"use client";

import * as React from "react";
import { ArrowDown01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeIcon } from "@/components/ui/huge-icon";
import { cn } from "@/lib/utils";

export interface SectionStatus {
  done: boolean;
  /** A short count after the tick, e.g. "2" or "+3". */
  count?: string;
}

export interface IntentSectionProps {
  title: string;
  status: SectionStatus;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

/**
 * One folding part of the design intent. The header says whether it is filled
 * in. A closed section stays mounted, so what was typed in it is kept.
 */
export function IntentSection({ title, status, open, onToggle, children }: IntentSectionProps) {
  const contentId = React.useId();

  return (
    <section className="rounded-[12px] border border-border bg-card">
      <h2>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={contentId}
          className="flex w-full cursor-pointer items-center gap-2 rounded-[12px] px-3 py-2.5 text-left outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <span className="min-w-0 flex-1 text-sm font-medium text-foreground">{title}</span>
          {status.done ? (
            <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-[#497d00]">
              <HugeIcon icon={Tick02Icon} size={16} />
              <span className="sr-only">Done</span>
              {status.count && <span>{status.count}</span>}
            </span>
          ) : (
            <span className="shrink-0 text-xs text-muted-foreground">Missing</span>
          )}
          <HugeIcon
            icon={ArrowDown01Icon}
            size={16}
            className={cn(
              "shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none",
              open && "rotate-180"
            )}
          />
        </button>
      </h2>
      <div id={contentId} hidden={!open} className="border-t border-border p-3">
        {children}
      </div>
    </section>
  );
}
