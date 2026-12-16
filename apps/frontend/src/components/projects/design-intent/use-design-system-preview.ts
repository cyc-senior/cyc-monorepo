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
  const [failed, setFailed] = React.useState(false);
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
          setFailed(false);
        })
        .catch(() => {
          if (!controller.signal.aborted) setFailed(true);
        });
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [projectId, key, enabled]);

  return { preview, failed };
}
