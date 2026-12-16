"use client";

import * as React from "react";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from "@/components/ui/combobox";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/form-field";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { listFonts, type FontFamilyInfo } from "@/lib/design-system-client";
import type { UiLibrary } from "@/lib/project-client";

/** The combobox value that stands for "no font chosen". */
const DEFAULT_OPTION = "Design system default";
/** Rows rendered at once; searching narrows the rest down. */
const MAX_ROWS = 40;

const CATEGORIES: Array<{ id: FontFamilyInfo["category"]; label: string }> = [
  { id: "sans", label: "Sans" },
  { id: "serif", label: "Serif" },
  { id: "display", label: "Display" },
  { id: "handwriting", label: "Handwriting" },
  { id: "mono", label: "Mono" },
];

/** The font a design system uses when none is chosen. */
const KIT_FONT: Record<UiLibrary, string> = { SHADCN: "Inter", MUI: "Roboto" };

const googleFamily = (family: string) => family.replace(/ /g, "+");

/** The name a row's preview face is registered under. */
const previewFace = (family: string) => `${family} (preview)`;

const requestedPreviews = new Set<string>();

/**
 * Loads just the letters of a family's own name, to draw its row in the list.
 * The face is renamed, so this subset never stands in for the full family.
 */
function loadPreviewFace(family: string) {
  if (requestedPreviews.has(family)) return;
  requestedPreviews.add(family);
  const url = `https://fonts.googleapis.com/css2?family=${googleFamily(family)}&text=${encodeURIComponent(family)}`;
  fetch(url)
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.text();
    })
    .then((css) => {
      const style = document.createElement("style");
      style.dataset.fontPreview = family;
      style.textContent = css.replace(
        /font-family:\s*'[^']*'/g,
        `font-family: '${previewFace(family)}'`
      );
      document.head.appendChild(style);
    })
    .catch(() => {
      // Offline or blocked: the row stays in the UI font, and may retry later.
      requestedPreviews.delete(family);
    });
}

/** Loads a whole family (the weights the specimen shows) once. */
function useFontStylesheet(font: FontFamilyInfo | null) {
  React.useEffect(() => {
    if (!font) return;
    const id = `font-specimen-${googleFamily(font.family)}`;
    if (document.getElementById(id)) return;
    const wanted = [400, 500, 700].filter((w) => font.weights.includes(w));
    const weights = wanted.length > 0 ? wanted : font.weights.slice(0, 1);
    const link = document.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    link.href = `https://fonts.googleapis.com/css2?family=${googleFamily(font.family)}:wght@${weights.join(";")}&display=swap`;
    document.head.appendChild(link);
  }, [font]);
}

/** A family's name drawn in the family itself, loaded once it scrolls into view. */
function FontName({ family }: { family: string }) {
  const ref = React.useRef<HTMLSpanElement | null>(null);
  React.useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        loadPreviewFace(family);
        observer.disconnect();
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [family]);

  return (
    <span
      ref={ref}
      className="truncate text-[15px] leading-6"
      style={{ fontFamily: `'${previewFace(family)}', var(--font-sans, sans-serif)` }}
    >
      {family}
    </span>
  );
}

interface FontPickerProps {
  id: string;
  label: string;
  fonts: FontFamilyInfo[];
  value: string | null;
  error?: string;
  onChange: (family: string | null) => void;
}

function FontPicker({ id, label, fonts, value, error, onChange }: FontPickerProps) {
  const [query, setQuery] = React.useState("");
  const [category, setCategory] = React.useState<FontFamilyInfo["category"] | null>(null);
  const [thaiOnly, setThaiOnly] = React.useState(false);

  const matches = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    return fonts.filter(
      (font) =>
        (!category || font.category === category) &&
        (!thaiOnly || font.subsets.includes("thai")) &&
        (!needle || font.family.toLowerCase().includes(needle))
    );
  }, [fonts, query, category, thaiOnly]);
  const items = React.useMemo(
    () => [DEFAULT_OPTION, ...matches.slice(0, MAX_ROWS).map((font) => font.family)],
    [matches]
  );

  const chip = (active: boolean) =>
    cn(
      "h-6 cursor-pointer rounded-full border px-2 text-xs font-medium",
      active
        ? "border-primary bg-primary text-primary-foreground hover:bg-primary-hover hover:text-primary-foreground"
        : "border-border bg-transparent text-muted-foreground hover:bg-muted"
    );

  return (
    <div className="space-y-2">
      <Label id={`${id}-label`} htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
      </Label>
      <Combobox
        items={items}
        filter={null}
        value={value ?? DEFAULT_OPTION}
        onValueChange={(next: string | null) =>
          onChange(!next || next === DEFAULT_OPTION ? null : next)
        }
        inputValue={query}
        onInputValueChange={(next: string, details) => {
          // Only what the designer types is a search; a selection is not.
          if (details.reason === "input-change" || details.reason === "input-clear") {
            setQuery(next);
          }
        }}
        onOpenChange={(open: boolean) => {
          if (!open) setQuery("");
        }}
      >
        <ComboboxTrigger
          id={id}
          aria-labelledby={`${id}-label ${id}`}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cn(
            "flex h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-[10px] border bg-card px-3 text-left text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
            error ? "border-destructive" : "border-border"
          )}
        >
          {value ? (
            <FontName key={value} family={value} />
          ) : (
            <span className="truncate">{DEFAULT_OPTION}</span>
          )}
        </ComboboxTrigger>
        <ComboboxContent className="min-w-[280px]">
          <ComboboxInput
            showTrigger={false}
            placeholder="Search fonts"
            aria-label={`Search ${label.toLowerCase()}`}
          />
          <div className="flex flex-wrap gap-1 px-2 pt-2" role="group" aria-label="Filter fonts">
            {CATEGORIES.map((option) => (
              <Button
                key={option.id}
                type="button"
                variant="ghost"
                aria-pressed={category === option.id}
                onClick={() => setCategory(category === option.id ? null : option.id)}
                className={chip(category === option.id)}
              >
                {option.label}
              </Button>
            ))}
            <Button
              type="button"
              variant="ghost"
              aria-pressed={thaiOnly}
              onClick={() => setThaiOnly(!thaiOnly)}
              className={chip(thaiOnly)}
            >
              Supports Thai
            </Button>
          </div>
          <ComboboxEmpty>No fonts match.</ComboboxEmpty>
          <ComboboxList>
            {(item: string) => (
              <ComboboxItem key={item} value={item} className="min-h-8">
                {item === DEFAULT_OPTION ? <span>{item}</span> : <FontName family={item} />}
              </ComboboxItem>
            )}
          </ComboboxList>
          {matches.length > MAX_ROWS && (
            <p className="px-3 pb-2 text-xs text-muted-foreground">
              Showing {MAX_ROWS} of {matches.length}. Search to find the rest.
            </p>
          )}
          {matches.length === 0 && (
            <p className="px-3 pb-2 text-xs text-muted-foreground">
              No fonts match. Try another search or filter.
            </p>
          )}
        </ComboboxContent>
      </Combobox>
      <FieldError id={id} error={error} />
    </div>
  );
}

export interface TypographySectionProps {
  designSystem: UiLibrary;
  headingFont: string | null;
  bodyFont: string | null;
  errors: { heading?: string; body?: string };
  onHeadingChange: (family: string | null) => void;
  onBodyChange: (family: string | null) => void;
}

/** Heading and body font, each picked from Google Fonts, with a specimen. */
export function TypographySection({
  designSystem,
  headingFont,
  bodyFont,
  errors,
  onHeadingChange,
  onBodyChange,
}: TypographySectionProps) {
  const [fonts, setFonts] = React.useState<FontFamilyInfo[]>([]);
  const [loadFailed, setLoadFailed] = React.useState(false);
  React.useEffect(() => {
    listFonts()
      .then(setFonts)
      .catch(() => setLoadFailed(true));
  }, []);

  const kitFamily = KIT_FONT[designSystem];
  const find = React.useCallback(
    (family: string | null) => fonts.find((font) => font.family === (family ?? kitFamily)) ?? null,
    [fonts, kitFamily]
  );
  const heading = React.useMemo(() => find(headingFont), [find, headingFont]);
  const body = React.useMemo(() => find(bodyFont), [find, bodyFont]);
  useFontStylesheet(heading);
  useFontStylesheet(body);

  const stack = (family: string | null) => `'${family ?? kitFamily}', sans-serif`;

  return (
    <div className="space-y-4 rounded-[14px] border border-border bg-card p-6 shadow-xs">
      <div className="space-y-1">
        <h3 className="font-heading text-xl font-medium text-foreground">Typography</h3>
        <p className="text-sm text-muted-foreground">
          Fonts from Google Fonts. Every design AI builds uses them.
        </p>
      </div>

      {loadFailed && (
        <p className="text-xs text-destructive">
          Couldn&apos;t load the font list. Reload the page to try again.
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FontPicker
          id="heading-font"
          label="Heading font"
          fonts={fonts}
          value={headingFont}
          error={errors.heading}
          onChange={onHeadingChange}
        />
        <FontPicker
          id="body-font"
          label="Body font"
          fonts={fonts}
          value={bodyFont}
          error={errors.body}
          onChange={onBodyChange}
        />
      </div>

      <div className="space-y-3 rounded-[10px] border border-border bg-muted/20 p-4 text-foreground">
        <p className="text-2xl font-bold leading-tight" style={{ fontFamily: stack(headingFont) }}>
          Book a study room in seconds
        </p>
        <p className="text-sm leading-6" style={{ fontFamily: stack(bodyFont) }}>
          Pick a time that suits your group, see which rooms are free and book one.
          จองห้องอ่านหนังสือสำหรับกลุ่มของคุณได้ในไม่กี่วินาที
        </p>
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm" style={{ fontFamily: stack(bodyFont) }}>
          <span className="font-normal">Regular 400</span>
          <span className="font-medium">Medium 500</span>
          <span className="font-bold">Bold 700</span>
        </div>
      </div>
    </div>
  );
}
