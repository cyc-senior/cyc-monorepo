"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-field";
import { HugeIcon } from "@/components/ui/huge-icon";
import { useFieldErrors, type FieldErrors } from "@/lib/use-field-errors";
import { serverFieldErrors } from "@/lib/server-field-errors";
import { defaultIconSet } from "@/lib/design-system-client";
import {
  getDesignIntent,
  putDesignIntent,
  listPersonas,
  type DesignIntentPayload,
  type IconSetId,
  type PersonaItem,
  type UiLibrary,
} from "@/lib/project-client";
import {
  BrandColorsField,
  COLOR_ROLES,
  EMPTY_COLORS,
  HEX_PATTERN,
  MAX_EXTRA_COLORS,
  type BrandColorValues,
  type ColorFieldId,
  type ColorRole,
  type ExtraColorDraft,
} from "./design-intent/BrandColorsField";
import { CiGuidelineField } from "./design-intent/CiGuidelineField";
import { DesignSystemSection } from "./design-intent/DesignSystemSection";
import { IconSetSection } from "./design-intent/IconSetSection";
import { IntentChecklist } from "./design-intent/IntentChecklist";
import { PersonasSection } from "./design-intent/PersonasSection";
import { ToneOfVoiceSection } from "./design-intent/ToneOfVoiceSection";
import { TypographySection } from "./design-intent/TypographySection";
import { useDesignSystemPreview } from "./design-intent/use-design-system-preview";

export interface DesignIntentFormProps {
  projectId: string;
  /** "setup": step 2 of the new-project wizard. "edit": changing it later. */
  mode: "setup" | "edit";
  /** Called after a successful save (go to the next step, or back). */
  onSaved: () => void;
  /** Where the Back button goes. */
  backHref: string;
}

type IntentField =
  | "design-system"
  | "accessibility"
  | ColorFieldId
  | "heading-font"
  | "body-font"
  | "icon-set"
  | "ci-guideline"
  | "tone-of-voice"
  | "tone-notes";

/** Main form fields (their control ids), in page order. */
const INTENT_FIELD_ORDER: IntentField[] = [
  "design-system",
  "accessibility",
  ...COLOR_ROLES.map((role): IntentField => `brand-color-${role}`),
  ...Array.from({ length: MAX_EXTRA_COLORS }, (_, i): IntentField[] => [
    `extra-color-${i}-name`,
    `extra-color-${i}-hex`,
    `extra-color-${i}-usage`,
  ]).flat(),
  "ci-guideline",
  "heading-font",
  "body-font",
  "icon-set",
  "tone-of-voice",
  "tone-notes",
];

/** API property → the field that shows its error. */
const INTENT_SERVER_FIELDS: Record<string, IntentField> = {
  designSystem: "design-system",
  designStandards: "accessibility",
  primaryColor: "brand-color-primary",
  secondaryColor: "brand-color-secondary",
  accentColor: "brand-color-accent",
  neutralColor: "brand-color-neutral",
  successColor: "brand-color-success",
  warningColor: "brand-color-warning",
  errorColor: "brand-color-error",
  infoColor: "brand-color-info",
  headingFont: "heading-font",
  bodyFont: "body-font",
  iconSet: "icon-set",
  brandGuidelines: "ci-guideline",
  toneOfVoice: "tone-of-voice",
  statement: "tone-notes",
};

const INTENT_LABELS = {
  designSystem: "Design system",
  designStandards: "Accessibility standard",
  headingFont: "Heading font",
  bodyFont: "Body font",
  iconSet: "Icon set",
  brandGuidelines: "CI guideline",
  toneOfVoice: "Tone of voice",
  statement: "Notes",
};

/**
 * The design intent form (personas, UI library, accessibility, brand colours,
 * CI guideline, typography, icon set, tone of voice) shared by the setup wizard
 * and the edit page. The page around it owns the header, so the mode is known
 * from the route instead of guessed after the intent loads.
 */
export function DesignIntentForm({ projectId, mode, onSaved, backHref }: DesignIntentFormProps) {
  const [designSystem, setDesignSystem] = React.useState<UiLibrary>("SHADCN");
  const [accessibilityStandard, setAccessibilityStandard] = React.useState("WCAG 2.2 AA");
  const [colors, setColors] = React.useState<BrandColorValues>(EMPTY_COLORS);
  const [extras, setExtras] = React.useState<ExtraColorDraft[]>([]);
  const [headingFont, setHeadingFont] = React.useState<string | null>(null);
  const [bodyFont, setBodyFont] = React.useState<string | null>(null);
  // Null until the designer picks a set: it then follows the design system.
  const [chosenIconSet, setChosenIconSet] = React.useState<IconSetId | null>(null);
  const [ciGuideline, setCiGuideline] = React.useState("");
  const [toneTags, setToneTags] = React.useState<string[]>([]);
  const [toneNotes, setToneNotes] = React.useState("");
  const [personas, setPersonas] = React.useState<PersonaItem[]>([]);

  const [loaded, setLoaded] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const { errors, setErrors, clearFieldError, focusFirstError } =
    useFieldErrors<IntentField>();
  const isEditMode = mode === "edit";

  React.useEffect(() => {
    async function loadData() {
      const [intent, personaList] = await Promise.all([
        getDesignIntent(projectId).catch(() => null),
        listPersonas(projectId, "MANUAL").catch(() => []),
      ]);
      if (intent) {
        if (intent.statement) setToneNotes(intent.statement);
        if (intent.brandGuidelines) setCiGuideline(intent.brandGuidelines);
        if (intent.toneOfVoice) {
          const tags = intent.toneOfVoice.split(",").map((t) => t.trim()).filter(Boolean);
          if (tags.length > 0) setToneTags(tags);
        }
        setColors(
          Object.fromEntries(
            COLOR_ROLES.map((role) => [role, intent[`${role}Color`] ?? null])
          ) as BrandColorValues
        );
        setExtras(
          (intent.extraColors ?? []).map((color) => ({ ...color, key: crypto.randomUUID() }))
        );
        setHeadingFont(intent.headingFont ?? null);
        setBodyFont(intent.bodyFont ?? null);
        const system: UiLibrary = intent.designSystem === "MUI" ? "MUI" : "SHADCN";
        setDesignSystem(system);
        if (intent.iconSet && intent.iconSet !== defaultIconSet(system)) {
          setChosenIconSet(intent.iconSet);
        }
        if (intent.designStandards && intent.designStandards.length > 0) {
          setAccessibilityStandard(intent.designStandards[0]);
        }
      }
      setPersonas(personaList);
      setLoaded(true);
    }
    if (projectId) {
      loadData();
    }
  }, [projectId]);

  const iconSet = chosenIconSet ?? defaultIconSet(designSystem);

  // What the preview is drawn from: only values that are valid so far.
  const validColor = (role: ColorRole) => {
    const value = colors[role];
    return value && HEX_PATTERN.test(value) ? value : null;
  };
  const roleColors = {
    secondaryColor: validColor("secondary"),
    accentColor: validColor("accent"),
    neutralColor: validColor("neutral"),
    successColor: validColor("success"),
    warningColor: validColor("warning"),
    errorColor: validColor("error"),
    infoColor: validColor("info"),
  };
  const draft: Partial<DesignIntentPayload> = {
    designSystem,
    designStandards: [accessibilityStandard],
    primaryColor: validColor("primary") ?? undefined,
    ...roleColors,
    extraColors: extras
      .filter((color) => color.name.trim() && color.usage.trim() && HEX_PATTERN.test(color.hex))
      .map(({ name, hex, usage }) => ({ name, hex, usage })),
    headingFont,
    bodyFont,
    iconSet,
  };
  const { preview, failed: previewFailed } = useDesignSystemPreview(projectId, draft, loaded);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    const invalid: FieldErrors<IntentField> = {};
    if (!colors.primary) {
      invalid["brand-color-primary"] = "Add your primary colour.";
    }
    for (const role of COLOR_ROLES) {
      const value = colors[role];
      if (value !== null && !HEX_PATTERN.test(value)) {
        invalid[`brand-color-${role}`] = value
          ? "Must be a 6-digit hex colour like #1A73E8."
          : "Enter a hex colour, or remove this colour.";
      }
    }
    extras.forEach((color, i) => {
      if (!color.name.trim()) invalid[`extra-color-${i}-name`] = "Give the colour a name.";
      if (!HEX_PATTERN.test(color.hex)) {
        invalid[`extra-color-${i}-hex`] = "Must be a 6-digit hex colour like #1A73E8.";
      }
      if (!color.usage.trim()) invalid[`extra-color-${i}-usage`] = "Say what the colour is used for.";
    });
    setErrors(invalid);
    setServerError(null);
    if (Object.keys(invalid).length > 0) {
      focusFirstError(INTENT_FIELD_ORDER);
      return;
    }
    setIsSubmitting(true);

    try {
      await putDesignIntent(projectId, {
        statement: toneNotes.trim() || undefined,
        designSystem,
        designStandards: accessibilityStandard ? [accessibilityStandard] : ["WCAG 2.1 AA"],
        primaryColor: colors.primary as string,
        ...roleColors,
        extraColors: extras.map(({ name, hex, usage }) => ({
          name: name.trim(),
          hex,
          usage: usage.trim(),
        })),
        headingFont,
        bodyFont,
        iconSet,
        brandGuidelines: ciGuideline.trim() || undefined,
        toneOfVoice: toneTags.join(", ") || undefined,
      });

      onSaved();
    } catch (err: unknown) {
      const server = serverFieldErrors(err, INTENT_SERVER_FIELDS, {
        fallback: "Couldn't save the design intent.",
        labels: INTENT_LABELS,
      });
      setErrors(server.fieldErrors);
      setServerError(server.formError);
      focusFirstError(INTENT_FIELD_ORDER);
    } finally {
      setIsSubmitting(false);
    }
  };

  const colorCount =
    COLOR_ROLES.filter((role) => colors[role] !== null).length + extras.length;
  const moreColors = colorCount - 1;
  const fontNames = [...new Set([headingFont, bodyFont].filter(Boolean))].join(" and ");

  return (
    <div className="space-y-8">
      <FormAlert message={serverError} />

      <div className="flex flex-col items-start gap-8 lg:flex-row">
        <div className="w-full min-w-0 flex-1 space-y-4">
          <PersonasSection projectId={projectId} personas={personas} onChange={setPersonas} />

          <form id="design-intent-form" onSubmit={handleSubmit} noValidate className="space-y-4">
            <DesignSystemSection
              designSystem={designSystem}
              accessibilityStandard={accessibilityStandard}
              errors={{
                designSystem: errors["design-system"],
                accessibility: errors.accessibility,
              }}
              onDesignSystemChange={(value) => {
                setDesignSystem(value);
                clearFieldError("design-system");
              }}
              onAccessibilityChange={(value) => {
                setAccessibilityStandard(value);
                clearFieldError("accessibility");
              }}
              previewHtml={preview?.html ?? null}
              previewFailed={previewFailed}
            />

            <div className="space-y-4 rounded-[14px] border border-border bg-card p-6 shadow-xs">
              <div className="space-y-1">
                <h3 className="font-heading text-xl font-medium text-foreground">Brand & CI</h3>
                <p className="text-sm text-muted-foreground">
                  Give each colour a job. Only the primary colour is required.
                </p>
              </div>

              <BrandColorsField
                values={colors}
                extras={extras}
                tokens={preview?.tokens ?? []}
                errors={errors as FieldErrors<ColorFieldId>}
                onChange={setColors}
                onExtrasChange={setExtras}
                onClearErrors={(ids) => ids.forEach(clearFieldError)}
              />

              <CiGuidelineField
                value={ciGuideline}
                error={errors["ci-guideline"]}
                onChange={(value) => {
                  setCiGuideline(value);
                  clearFieldError("ci-guideline");
                }}
              />
            </div>

            <TypographySection
              designSystem={designSystem}
              headingFont={headingFont}
              bodyFont={bodyFont}
              errors={{ heading: errors["heading-font"], body: errors["body-font"] }}
              onHeadingChange={(family) => {
                setHeadingFont(family);
                clearFieldError("heading-font");
              }}
              onBodyChange={(family) => {
                setBodyFont(family);
                clearFieldError("body-font");
              }}
            />

            <IconSetSection
              value={iconSet}
              error={errors["icon-set"]}
              onChange={(set) => {
                setChosenIconSet(set);
                clearFieldError("icon-set");
              }}
            />

            <ToneOfVoiceSection
              tags={toneTags}
              notes={toneNotes}
              errors={{ tags: errors["tone-of-voice"], notes: errors["tone-notes"] }}
              onTagsChange={(tags) => {
                setToneTags(tags);
                clearFieldError("tone-of-voice");
              }}
              onNotesChange={(notes) => {
                setToneNotes(notes);
                clearFieldError("tone-notes");
              }}
            />
          </form>
        </div>

        <div className="h-fit w-full shrink-0 self-start lg:sticky lg:top-6 lg:w-80 xl:w-96">
          <IntentChecklist
            items={[
              { done: "Project description", missing: "Project description" },
              {
                done:
                  personas.length > 0
                    ? `${personas.length} ${personas.length === 1 ? "persona" : "personas"}`
                    : null,
                missing: "Personas",
              },
              {
                done: `${designSystem === "MUI" ? "Material UI" : "shadcn"} components`,
                missing: "Design system components",
              },
              { done: accessibilityStandard || null, missing: "Accessibility standard" },
              {
                done: colors.primary
                  ? moreColors > 0
                    ? `Primary + ${moreColors} more ${moreColors === 1 ? "colour" : "colours"}`
                    : "Primary colour"
                  : null,
                missing: "Brand colours",
              },
              { done: ciGuideline.trim() ? "CI guideline" : null, missing: "CI guideline" },
              {
                done: fontNames ? `Typography: ${fontNames}` : "Typography: design system font",
                missing: "Typography",
              },
              { done: `Icon set: ${ICON_SET_NAMES[iconSet]}`, missing: "Icon set" },
              {
                done: toneTags.length > 0 || toneNotes.trim() ? "Tone of voice" : null,
                missing: "Tone of voice",
              },
            ]}
          />
        </div>
      </div>

      <div className="flex items-center justify-between pt-4">
        <Button
          type="button"
          variant="outline"
          asChild
          className="h-8 cursor-pointer gap-2 rounded-[10px] border-border px-3 text-sm font-medium hover:bg-muted"
        >
          <Link href={backHref}>
            <HugeIcon icon={ArrowLeft01Icon} size={16} />
            <span>Back</span>
          </Link>
        </Button>

        <Button
          type="submit"
          form="design-intent-form"
          disabled={isSubmitting}
          className="h-8 cursor-pointer gap-2 rounded-[10px] bg-primary px-3.5 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
        >
          <span>
            {isSubmitting
              ? "Saving..."
              : isEditMode
                ? "Save design intent"
                : "Next: preview design system"}
          </span>
          <HugeIcon icon={isEditMode ? Tick02Icon : ArrowRight01Icon} size={16} />
        </Button>
      </div>
    </div>
  );
}

const ICON_SET_NAMES: Record<IconSetId, string> = {
  LUCIDE: "Lucide",
  MATERIAL_SYMBOLS: "Material Symbols",
  HUGEICONS: "Hugeicons (free set)",
  HEROICONS: "Heroicons",
  TABLER: "Tabler",
  PHOSPHOR: "Phosphor",
};
