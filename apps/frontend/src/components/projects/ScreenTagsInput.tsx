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

/** `screens` plus the new names in `text` (comma-separated). */
export function withScreens(screens: string[], text: string): string[] {
  const names = text
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);
  return [...new Set([...screens, ...names])];
}

/**
 * Screen names typed by the designer, shown as badges in the input. Enter or a
 * comma adds the typed name; Backspace in the empty input removes the last one.
 * Names can't contain commas: the story stores them as a comma-separated list.
 *
 * A name still being typed stays in the input when focus leaves, so the form
 * must count it on submit (`withScreens(screens, draft)`). Adding it on blur
 * would reflow the row and can move the button being clicked.
 */
export function ScreenTagsInput({
  id,
  screens,
  onChange,
  draft,
  onDraftChange,
  error,
  describedBy,
  placeholder,
}: {
  id: string;
  screens: string[];
  onChange: (screens: string[]) => void;
  /** The text in the input, not yet a badge. */
  draft: string;
  onDraftChange: (draft: string) => void;
  error?: string;
  /** Id of the hint under the input. */
  describedBy?: string;
  placeholder: string;
}) {
  const anchor = useComboboxAnchor();
  /** The list is closing because focus is leaving. */
  const leaving = React.useRef(false);
  const typed = draft.trim();
  /** The list offers just the typed name, if it is new. */
  const options = typed && !screens.includes(typed) ? [typed] : [];

  const add = (text: string) => {
    onChange(withScreens(screens, text));
    onDraftChange("");
  };

  return (
    <Combobox
      items={options}
      // The one option is built from the draft, so nothing is filtered out.
      filter={null}
      multiple
      autoHighlight
      openOnInputClick={false}
      value={screens}
      onValueChange={(next: string[]) => onChange(next)}
      inputValue={draft}
      onInputValueChange={(value) => {
        // Closing the list on the way out would empty the input.
        if (leaving.current && value === "") return;
        if (value.includes(",")) add(value);
        else onDraftChange(value);
      }}
      onOpenChange={(open, { reason }) => {
        leaving.current =
          !open && (reason === "outside-press" || reason === "focus-out");
      }}
    >
      <ComboboxChips ref={anchor} className="min-h-10 w-full rounded-[10px] bg-background">
        <ComboboxValue>
          {screens.map((screen) => (
            <ComboboxChip
              key={screen}
              removeLabel={`Remove ${screen}`}
              className="h-6 rounded-[8px]"
            >
              {screen}
            </ComboboxChip>
          ))}
        </ComboboxValue>
        <ComboboxChipsInput
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={
            [describedBy, error && `${id}-error`].filter(Boolean).join(" ") || undefined
          }
          placeholder={screens.length === 0 ? placeholder : ""}
          onFocus={() => {
            leaving.current = false;
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault(); // never submit the story form
            // With the list open, Enter picks its option instead.
            if (e.currentTarget.getAttribute("aria-expanded") !== "true") {
              add(e.currentTarget.value);
            }
          }}
        />
      </ComboboxChips>
      {typed && (
        <ComboboxContent anchor={anchor}>
          <ComboboxEmpty>Already added.</ComboboxEmpty>
          <ComboboxList>
            {(name: string) => (
              <ComboboxItem key={name} value={name}>
                Add &ldquo;{name}&rdquo;
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      )}
    </Combobox>
  );
}
