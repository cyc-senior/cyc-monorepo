"use client";

import * as React from "react";
import { onApiCacheInvalidated } from "@/lib/api-client";

/**
 * A counter that goes up whenever a write (in this tab or another) changes
 * the data of one of `paths` (GET endpoints such as `/projects/abc`). Put it
 * in a loading effect's dependencies so the screen reloads after an edit
 * instead of showing old data until a page refresh. Empty or null paths are
 * ignored.
 */
export function useApiDataVersion(
  ...paths: Array<string | null | undefined>
): number {
  const [version, setVersion] = React.useState(0);
  const key = paths.filter(Boolean).join("\n");

  React.useEffect(() => {
    if (!key) return;
    return onApiCacheInvalidated(key.split("\n"), () => setVersion((v) => v + 1));
  }, [key]);

  return version;
}
