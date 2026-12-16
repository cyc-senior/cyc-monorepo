"use client";

import * as React from "react";
import {
  Add01Icon,
  ArrowDataTransferVerticalIcon,
  ArrowDown01Icon,
  Cancel01Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ColorPicker } from "@/components/ui/color-picker";
import { FieldError, fieldControlProps } from "@/components/ui/form-field";
import { HugeIcon } from "@/components/ui/huge-icon";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { ColorToken } from "@/lib/design-system-client";
import type { ExtraColor } from "@/lib/project-client";
import type { FieldErrors } from "@/lib/use-field-errors";

export type ColorRole =
  | "primary"
  | "secondary"
  | "accent"
  | "neutral"
  | "success"
  | "warning"
  | "error"
  | "info";

/** A role's colour as typed: null while the slot is empty. */
export type BrandColorValues = Record<ColorRole, string | null>;

export const EMPTY_COLORS: BrandColorValues = {
  primary: null,
  secondary: null,
  accent: null,
  neutral: null,
  success: null,
  warning: null,
  error: null,
  info: null,
};

/** An extra colour being edited, with a stable key for its row. */
export type ExtraColorDraft = ExtraColor & { key: string };

export const MAX_EXTRA_COLORS = 6;

export const HEX_PATTERN = /^#[0-9A-Fa-f]{6}$/;

/** The control id of a colour slot, and its key in the form's errors. */
export type ColorFieldId =
  | `brand-color-${ColorRole}`
  | `extra-color-${number}-${"name" | "hex" | "usage"}`;

interface RoleInfo {
  role: ColorRole;
  label: string;
  usedFor: string;
  /** What the slot starts at when it is added. */
  start: string;
}

const BRAND_ROLES: RoleInfo[] = [
  {
    role: "primary",
    label: "Primary",
    usedFor: "Main buttons, links, focus rings and selected states.",
    start: "#1A73E8",
  },
  {
    role: "secondary",
    label: "Secondary",
    usedFor: "Second-level buttons and supporting brand areas.",
    start: "#0F172A",
  },
  {
    role: "accent",
    label: "Accent",
    usedFor: "Small highlights that should catch the eye, like badges and tags.",
    start: "#F59E0B",
  },
  {
    role: "neutral",
    label: "Neutral",
    usedFor: "Tints body text, borders and quiet backgrounds. Pick a greyish colour.",
    start: "#64748B",
  },
];

const STATUS_ROLES: RoleInfo[] = [
  { role: "success", label: "Success", usedFor: "Something worked, like a paid order.", start: "#15803D" },
  { role: "warning", label: "Warning", usedFor: "Something needs a look, like a card about to expire.", start: "#B45309" },
  { role: "error", label: "Error", usedFor: "Something failed, and buttons that delete things.", start: "#DC2626" },
  { role: "info", label: "Info", usedFor: "Neutral news, like a new version being available.", start: "#1D4ED8" },
];

export const COLOR_ROLES: ColorRole[] = [...BRAND_ROLES, ...STATUS_ROLES].map(
  (info) => info.role
);

/** White or near-black, for text in the usage examples until the preview answers. */
function textOn(hex: string): string {
  if (!HEX_PATTERN.test(hex)) return "#FFFFFF";
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? "#0A0A0A" : "#FFFFFF";
}

/** A tiny picture of where the colour ends up. */
function UsageExample({ role, hex }: { role: ColorRole; hex: string }) {
  const color = HEX_PATTERN.test(hex) ? hex : "#CBD5E1";
  const filled = { backgroundColor: color, color: textOn(color) };
  const chip = "rounded-full px-2 py-0.5 text-[11px] font-medium";
  const button = "rounded-[8px] px-2.5 py-1 text-[11px] font-medium";

  switch (role) {
    case "primary":
      return <span aria-hidden className={button} style={filled}>Save</span>;
    case "secondary":
      return <span aria-hidden className={button} style={filled}>Preview</span>;
    case "accent":
      return (
        <span
          aria-hidden
          className={chip}
          style={{
            backgroundColor: `color-mix(in srgb, ${color} 15%, white)`,
            color: `color-mix(in srgb, ${color} 45%, black)`,
          }}
        >
          Popular
        </span>
      );
    case "neutral":
      return (
        <span
          aria-hidden
          className="flex w-16 flex-col gap-1 rounded-[8px] border p-1.5"
          style={{
            borderColor: `color-mix(in srgb, ${color} 25%, white)`,
            backgroundColor: `color-mix(in srgb, ${color} 7%, white)`,
          }}
        >
          <span className="h-1 rounded-full" style={{ backgroundColor: `color-mix(in srgb, ${color} 30%, black)` }} />
          <span className="h-1 w-2/3 rounded-full" style={{ backgroundColor: color }} />
        </span>
      );
    case "success":
      return <span aria-hidden className={chip} style={filled}>Paid</span>;
    case "warning":
      return <span aria-hidden className={chip} style={filled}>Pending</span>;
    case "error":
      return <span aria-hidden className={button} style={filled}>Delete</span>;
    case "info":
      return <span aria-hidden className={chip} style={filled}>New</span>;
  }
}

/** A swatch that opens the colour picker, with a hex field next to it. */
function SwatchInput({
  id,
  name,
  value,
  error,
  onChange,
}: {
  id: string;
  name: string;
  value: string;
  error?: string;
  onChange: (hex: string) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={`Pick the ${name} colour`}
            className="size-9 shrink-0 cursor-pointer rounded-[10px] border border-border shadow-2xs outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            style={{ backgroundColor: HEX_PATTERN.test(value) ? value : "transparent" }}
          />
        </PopoverTrigger>
        <PopoverContent>
          <ColorPicker value={value} onChange={onChange} />
        </PopoverContent>
      </Popover>
      <Input
        {...fieldControlProps(id, error)}
        aria-label={`${name} hex code`}
        value={value}
        onChange={(e) => {
          const typed = e.target.value.trim().toUpperCase();
          onChange(typed === "" || typed.startsWith("#") ? typed : `#${typed}`);
        }}
        placeholder="#1A73E8"
        maxLength={7}
        spellCheck={false}
        className="h-9 w-28 rounded-[10px] font-mono text-sm uppercase"
      />
    </div>
  );
}

function Contrast({ token }: { token: ColorToken | undefined }) {
  if (!token) return null;
  const grade = token.aaa ? "AAA" : token.aa ? "AA" : "Low";
  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
      title={`Text on this colour is ${token.foreground}, at ${token.contrast.toFixed(2)}:1.`}
    >
      <span>Text contrast {token.contrast.toFixed(2)}:1</span>
      <span
        className={cn(
          "rounded-full border px-1.5 py-px text-[10px] font-semibold",
          token.aa
            ? "border-[#497d00]/40 text-[#497d00]"
            : "border-destructive/40 text-destructive"
        )}
      >
        {grade}
      </span>
    </span>
  );
}

function RoleSlot({
  info,
  value,
  error,
  token,
  required,
  onChange,
}: {
  info: RoleInfo;
  value: string | null;
  error?: string;
  token: ColorToken | undefined;
  required?: boolean;
  onChange: (hex: string | null) => void;
}) {
  const id = `brand-color-${info.role}`;

  if (value === null) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-[10px] border border-dashed border-border p-3">
        <div className="min-w-0 space-y-0.5">
          <p className="text-sm font-medium text-foreground">
            {info.label}{" "}
            {required ? (
              <span className="text-destructive">*</span>
            ) : (
              <span className="font-normal text-muted-foreground">(optional)</span>
            )}
          </p>
          <p className="text-xs text-muted-foreground">
            Used for: {info.usedFor}
            {required ? "" : " Left empty, the design system's own colour is used."}
          </p>
          <FieldError id={id} error={error} />
        </div>
        <Button
          id={id}
          type="button"
          variant="outline"
          aria-label={`Add ${info.label.toLowerCase()} colour`}
          aria-describedby={error ? `${id}-error` : undefined}
          onClick={() => onChange(info.start)}
          className="h-8 shrink-0 cursor-pointer gap-1 rounded-[10px] border-border px-2.5 text-sm font-medium hover:bg-muted"
        >
          <HugeIcon icon={Add01Icon} size={16} />
          <span>Add</span>
        </Button>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "space-y-2 rounded-[10px] border p-3",
        error ? "border-destructive" : "border-border"
      )}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-[160px] flex-1 space-y-0.5">
          <p className="text-sm font-medium text-foreground">
            {info.label} {required && <span className="text-destructive">*</span>}
          </p>
          <p className="text-xs text-muted-foreground">Used for: {info.usedFor}</p>
        </div>
        <UsageExample role={info.role} hex={value} />
        <SwatchInput
          id={id}
          name={info.label.toLowerCase()}
          value={value}
          error={error}
          onChange={onChange}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Remove ${info.label.toLowerCase()} colour`}
          onClick={() => onChange(null)}
          className="size-7 shrink-0 cursor-pointer text-muted-foreground hover:text-destructive"
        >
          <HugeIcon icon={Cancel01Icon} size={14} />
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {HEX_PATTERN.test(value) ? <Contrast token={token} /> : <span />}
        <FieldError id={id} error={error} />
      </div>
    </div>
  );
}

function SwapButton({
  a,
  b,
  onSwap,
}: {
  a: RoleInfo;
  b: RoleInfo;
  onSwap: () => void;
}) {
  return (
    <div className="flex justify-center">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={onSwap}
        className="h-6 cursor-pointer gap-1 rounded-[8px] px-2 text-xs text-muted-foreground hover:text-foreground"
      >
        <HugeIcon icon={ArrowDataTransferVerticalIcon} size={14} />
        <span>
          Swap {a.label.toLowerCase()} and {b.label.toLowerCase()}
        </span>
      </Button>
    </div>
  );
}

export interface BrandColorsFieldProps {
  values: BrandColorValues;
  extras: ExtraColorDraft[];
  /** Resolved colours from the preview endpoint, for the contrast badges. */
  tokens: ColorToken[];
  errors: FieldErrors<ColorFieldId>;
  onChange: (values: BrandColorValues) => void;
  onExtrasChange: (extras: ExtraColorDraft[]) => void;
  /** Called with the ids whose errors no longer apply. */
  onClearErrors: (ids: ColorFieldId[]) => void;
}

/** The brand colours by role: what each one is for, and what it looks like. */
export function BrandColorsField({
  values,
  extras,
  tokens,
  errors,
  onChange,
  onExtrasChange,
  onClearErrors,
}: BrandColorsFieldProps) {
  const hasStatus = STATUS_ROLES.some((info) => values[info.role] !== null);
  const [statusOpen, setStatusOpen] = React.useState(false);
  const statusHasError = STATUS_ROLES.some(
    (info) => errors[`brand-color-${info.role}`]
  );

  const set = (role: ColorRole, hex: string | null) => {
    onClearErrors([`brand-color-${role}`]);
    onChange({ ...values, [role]: hex });
  };
  const swap = (a: ColorRole, b: ColorRole) => {
    onClearErrors([`brand-color-${a}`, `brand-color-${b}`]);
    onChange({ ...values, [a]: values[b], [b]: values[a] });
  };

  const tokenFor = (role: ColorRole) => {
    const token = tokens.find((t) => t.role === role);
    // The preview lags the input by a moment: don't show another colour's ratio.
    return token && token.hex === values[role]?.toUpperCase() ? token : undefined;
  };

  const slot = (info: RoleInfo) => (
    <RoleSlot
      key={info.role}
      info={info}
      value={values[info.role]}
      error={errors[`brand-color-${info.role}`]}
      token={tokenFor(info.role)}
      required={info.role === "primary"}
      onChange={(hex) => set(info.role, hex)}
    />
  );

  const updateExtra = (index: number, patch: Partial<ExtraColor>) => {
    onClearErrors(
      (Object.keys(patch) as Array<keyof ExtraColor>).map(
        (field) => `extra-color-${index}-${field}` as ColorFieldId
      )
    );
    onExtrasChange(
      extras.map((extra, i) => (i === index ? { ...extra, ...patch } : extra))
    );
  };
  const removeExtra = (index: number) => {
    // The rows after this one move up, so their errors no longer line up.
    onClearErrors(
      extras.flatMap((_, i) =>
        (["name", "hex", "usage"] as const).map(
          (field) => `extra-color-${i}-${field}` as ColorFieldId
        )
      )
    );
    onExtrasChange(extras.filter((_, i) => i !== index));
  };

  const [primary, secondary, accent, neutral] = BRAND_ROLES;

  return (
    <div className="space-y-2">
      {slot(primary)}
      {values.primary !== null && values.secondary !== null && (
        <SwapButton a={primary} b={secondary} onSwap={() => swap("primary", "secondary")} />
      )}
      {slot(secondary)}
      {values.secondary !== null && values.accent !== null && (
        <SwapButton a={secondary} b={accent} onSwap={() => swap("secondary", "accent")} />
      )}
      {slot(accent)}
      {slot(neutral)}

      <Collapsible open={statusOpen || statusHasError} onOpenChange={setStatusOpen}>
        <CollapsibleTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className="h-8 cursor-pointer gap-1.5 rounded-[10px] px-2 text-sm font-medium"
          >
            <span>Advanced: status colours</span>
            {hasStatus && (
              <span className="rounded-full bg-muted px-1.5 text-xs text-muted-foreground">
                {STATUS_ROLES.filter((info) => values[info.role] !== null).length} set
              </span>
            )}
            <HugeIcon
              icon={ArrowDown01Icon}
              size={16}
              className={cn("transition-transform", (statusOpen || statusHasError) && "rotate-180")}
            />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-2 pt-2">
          {STATUS_ROLES.map(slot)}
        </CollapsibleContent>
      </Collapsible>

      <div className="space-y-2 pt-2">
        <div className="space-y-0.5">
          <p className="text-sm font-medium text-foreground">Other brand colours</p>
          <p className="text-xs text-muted-foreground">
            Colours that fit none of the roles above. Say what each one is for, AI reads it.
          </p>
        </div>
        {extras.map((extra, index) => {
          const fieldId = (field: "name" | "hex" | "usage") =>
            `extra-color-${index}-${field}` as ColorFieldId;
          return (
            <div key={extra.key} className="space-y-2 rounded-[10px] border border-border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  {...fieldControlProps(fieldId("name"), errors[fieldId("name")])}
                  aria-label={`Colour ${index + 1} name`}
                  placeholder="Name, e.g. Gold tier"
                  value={extra.name}
                  maxLength={60}
                  onChange={(e) => updateExtra(index, { name: e.target.value })}
                  className="h-9 min-w-[140px] flex-1 rounded-[10px] text-sm"
                />
                <SwatchInput
                  id={fieldId("hex")}
                  name={extra.name.trim() || `colour ${index + 1}`}
                  value={extra.hex}
                  error={errors[fieldId("hex")]}
                  onChange={(hex) => updateExtra(index, { hex })}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${extra.name.trim() || `colour ${index + 1}`}`}
                  onClick={() => removeExtra(index)}
                  className="size-7 shrink-0 cursor-pointer text-muted-foreground hover:text-destructive"
                >
                  <HugeIcon icon={Cancel01Icon} size={14} />
                </Button>
              </div>
              <Input
                {...fieldControlProps(fieldId("usage"), errors[fieldId("usage")])}
                aria-label={`Colour ${index + 1} is used for`}
                placeholder="Used for, e.g. badges of gold members"
                value={extra.usage}
                maxLength={200}
                onChange={(e) => updateExtra(index, { usage: e.target.value })}
                className="h-9 rounded-[10px] text-sm"
              />
              {(["name", "hex", "usage"] as const).map((field) => (
                <FieldError key={field} id={fieldId(field)} error={errors[fieldId(field)]} />
              ))}
            </div>
          );
        })}
        {extras.length < MAX_EXTRA_COLORS && (
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              onExtrasChange([
                ...extras,
                { key: crypto.randomUUID(), name: "", hex: "#C9A227", usage: "" },
              ])
            }
            className="h-8 cursor-pointer gap-1 rounded-[10px] border-border px-2.5 text-sm font-medium hover:bg-muted"
          >
            <HugeIcon icon={Add01Icon} size={16} />
            <span>Add colour</span>
          </Button>
        )}
      </div>
    </div>
  );
}
