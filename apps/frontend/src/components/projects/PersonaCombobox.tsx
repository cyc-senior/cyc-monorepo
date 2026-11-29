"use client";

import * as React from "react";
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
  useComboboxAnchor,
} from "@/components/ui/combobox";
import type { PersonaItem } from "@/lib/project-client";

/** Picks several of the project's personas; each shows as a badge in the input. */
export function PersonaCombobox({
  id,
  personas,
  selectedIds,
  onChange,
  error,
  disabled,
  placeholder,
}: {
  id: string;
  personas: PersonaItem[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  error?: string;
  disabled?: boolean;
  placeholder: string;
}) {
  const anchor = useComboboxAnchor();
  // In the order picked; ids of personas that no longer exist are left out.
  const selected = selectedIds.flatMap(
    (selectedId) => personas.find((p) => p.id === selectedId) ?? []
  );

  return (
    <Combobox
      items={personas}
      multiple
      autoHighlight
      disabled={disabled}
      value={selected}
      onValueChange={(next: PersonaItem[]) => onChange(next.map((p) => p.id))}
      itemToStringLabel={(p: PersonaItem) => p.name}
      isItemEqualToValue={(a: PersonaItem, b: PersonaItem) => a.id === b.id}
    >
      <ComboboxChips ref={anchor} className="min-h-10 w-full rounded-[10px] bg-background">
        <ComboboxValue>
          {selected.map((p) => (
            <ComboboxChip
              key={p.id}
              removeLabel={`Remove ${p.name}`}
              className="h-6 rounded-[8px] border border-[#d9f99d] bg-[#ecfccb] text-[#4d7c0f]"
            >
              {p.name}
              {p.age ? `, ${p.age}` : ""}
            </ComboboxChip>
          ))}
        </ComboboxValue>
        <ComboboxChipsInput
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          placeholder={selected.length === 0 ? placeholder : ""}
          // Enter picks from the list; it must never submit the story form.
          onKeyDown={(e) => {
            if (e.key === "Enter") e.preventDefault();
          }}
        />
      </ComboboxChips>
      <ComboboxContent anchor={anchor}>
        <ComboboxEmpty>No personas found.</ComboboxEmpty>
        <ComboboxList>
          {(p: PersonaItem) => (
            <ComboboxItem key={p.id} value={p}>
              <span className="min-w-0">
                <span className="font-medium">{p.name}</span>
                {p.age ? ` (${p.age} y/o)` : ""}
                {p.shortDescription ? ` - ${p.shortDescription}` : ""}
              </span>
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
