"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/** `0:42`, `12:05`, `1:03:12`. */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/** One clock for every running timer on the page, ticking each second. */
const clock = {
  now: Date.now(),
  listeners: new Set<() => void>(),
  timer: undefined as number | undefined,
  subscribe(listener: () => void) {
    clock.listeners.add(listener);
    if (clock.timer === undefined) {
      clock.now = Date.now();
      clock.timer = window.setInterval(() => {
        clock.now = Date.now();
        clock.listeners.forEach((l) => l());
      }, 1000);
    }
    return () => {
      clock.listeners.delete(listener);
      if (clock.listeners.size === 0) {
        window.clearInterval(clock.timer);
        clock.timer = undefined;
      }
    };
  },
};
const noSubscribe = () => () => {};

/** The time, updated every second while `active`. */
function useNow(active: boolean): number {
  return React.useSyncExternalStore(
    active ? clock.subscribe : noSubscribe,
    () => clock.now,
    () => clock.now
  );
}

/**
 * Time since `since` (server epoch ms), counting up each second; fixed once
 * `until` is known. `offset` is the server clock minus this browser's, so
 * every browser shows the same time for the same job.
 */
export function Elapsed({
  since,
  until,
  offset = 0,
  className,
}: {
  since: number;
  until?: number | null;
  offset?: number;
  className?: string;
}) {
  const running = until == null;
  const now = useNow(running);
  const ms = (running ? now + offset : until) - since;
  return (
    <span
      className={cn("shrink-0 font-mono text-xs tabular-nums text-muted-foreground", className)}
      // Screen readers would hear a new number every second.
      aria-hidden={running ? "true" : undefined}
    >
      {formatDuration(ms)}
    </span>
  );
}
