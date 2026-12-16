"use client";

import * as React from "react";
import { FieldError } from "@/components/ui/form-field";
import { cn } from "@/lib/utils";
import { listIconSets, type IconSetInfo } from "@/lib/design-system-client";
import type { IconSetId } from "@/lib/project-client";

export interface IconSetSectionProps {
  value: IconSetId;
  error?: string;
  onChange: (set: IconSetId) => void;
}

/** The icon set of the project's designs, chosen by looking at it. */
export function IconSetSection({ value, error, onChange }: IconSetSectionProps) {
  const [sets, setSets] = React.useState<IconSetInfo[]>([]);
  const [loadFailed, setLoadFailed] = React.useState(false);
  React.useEffect(() => {
    listIconSets()
      .then(setSets)
      .catch(() => setLoadFailed(true));
  }, []);

  return (
    <div className="space-y-4 rounded-[14px] border border-border bg-card p-6 shadow-xs">
      <div className="space-y-1">
        <h3 id="icon-set-title" className="font-heading text-xl font-medium text-foreground">
          Icon set
        </h3>
        <p className="text-sm text-muted-foreground">
          Every icon in the designs comes from this set.
        </p>
      </div>

      {loadFailed && (
        <p className="text-xs text-destructive">
          Couldn&apos;t load the icon sets. Reload the page to try again.
        </p>
      )}

      <div
        role="radiogroup"
        aria-labelledby="icon-set-title"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
      >
        {sets.map((set) => {
          const selected = set.id === value;
          return (
            <label
              key={set.id}
              className={cn(
                "flex cursor-pointer flex-col gap-3 rounded-[10px] border p-3 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring/50",
                selected ? "border-primary bg-primary/5" : "border-border hover:bg-muted/40"
              )}
            >
              <span className="flex items-center gap-2">
                <input
                  type="radio"
                  name="icon-set"
                  value={set.id}
                  checked={selected}
                  onChange={() => onChange(set.id)}
                  className="size-4 accent-primary"
                />
                <span className="text-sm font-medium text-foreground">{set.label}</span>
              </span>
              <span aria-hidden className="grid grid-cols-8 gap-1 text-foreground">
                {set.samples.map((sample) => (
                  <span
                    key={sample.name}
                    className="flex aspect-square items-center justify-center [&>svg]:size-5"
                    // SVG markup from our own API, drawn from the icon packages.
                    dangerouslySetInnerHTML={{ __html: sample.svg }}
                  />
                ))}
              </span>
            </label>
          );
        })}
      </div>
      <FieldError id="icon-set" error={error} />
    </div>
  );
}
