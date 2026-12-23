"use client";

import * as React from "react";
import {
  previewDesignIntent,
  type DesignSystemPreviewResult,
} from "@/lib/design-system-client";
import type { DesignIntentPayload } from "@/lib/project-client";

const DEBOUNCE_MS = 400;

/**
 * The server-rendered preview of a design intent being edited, refetched
 * shortly after the draft stops changing. The last preview stays up while the
 * next one loads.
 */
export function useDesignSystemPreview(
  projectId: string,
  draft: Partial<DesignIntentPayload>,
  enabled: boolean
) {
  const [preview, setPreview] = React.useState<DesignSystemPreviewResult | null>(null);
  /** The draft the last finished request was for, and whether it failed. */
  const [settled, setSettled] = React.useState<{ key: string; failed: boolean } | null>(null);
  // Compared by value: the caller builds a new object on every render.
  const key = JSON.stringify(draft);

  React.useEffect(() => {
    if (!enabled || !projectId) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      previewDesignIntent(
        projectId,
        JSON.parse(key) as Partial<DesignIntentPayload>,
        controller.signal
      )
        .then((result) => {
          setPreview(result);
          setSettled({ key, failed: false });
        })
        .catch(() => {
          if (!controller.signal.aborted) setSettled({ key, failed: true });
        });
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [projectId, key, enabled]);

  const current = settled?.key === key;
  return {
    preview,
    updating: !current,
    failed: current && settled.failed,
  };
}
