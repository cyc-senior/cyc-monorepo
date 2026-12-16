"use client";

import * as React from "react";
import Link from "next/link";
import {
  useDefaultLayout,
  type GroupImperativeHandle,
  type LayoutStorage,
} from "react-resizable-panels";
import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-field";
import { HugeIcon } from "@/components/ui/huge-icon";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import { StepProgress } from "@/components/wizard/StepProgress";
import { useSidebarMode } from "@/contexts/sidebar-context";
import { cn } from "@/lib/utils";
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
import { IntentPreviewPane, type TileFocus } from "./design-intent/IntentPreviewPane";
import { IntentSection, type SectionStatus } from "./design-intent/IntentSection";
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

type SectionId =
  | "personas"
  | "design-system"
  | "colors"
  | "typography"
  | "icons"
  | "ci"
  | "tone";

/** The preview tile a section is about; sections without one leave the preview as it is. */
const SECTION_TILES: Partial<Record<SectionId, string>> = {
  "design-system": "buttons",
  colors: "colors",
  typography: "type",
  icons: "icons",
};

/** The section a field's control is in, to open it when the field has an error. */
function sectionOf(field: IntentField): SectionId {
  if (field.startsWith("brand-color-") || field.startsWith("extra-color-")) return "colors";
  switch (field) {
    case "heading-font":
    case "body-font":
      return "typography";
    case "icon-set":
      return "icons";
    case "ci-guideline":
      return "ci";
    case "tone-of-voice":
    case "tone-notes":
      return "tone";
    default:
      return "design-system";
  }
}

const CONFIG_DEFAULT_PERCENT = 40;
const CONFIG_MIN_PX = 380;

/** localStorage for the split layout; never throws (private mode, blocked storage). */
const safeLocalStorage: LayoutStorage = {
  getItem: (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch {}
  },
};

const DESKTOP_QUERY = "(min-width: 1024px)";

/** Split view from 1024px up; assumed on the server so desktop never flashes tabs. */
function useIsDesktop(): boolean {
  return React.useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(DESKTOP_QUERY);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => true
  );
}

/**
 * The design intent (personas, UI library, accessibility, brand colours,
 * typography, icon set, CI guideline, tone of voice) next to a live preview of
 * the design system it makes. Fills the page; shared by the setup wizard and
 * the edit page.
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

  const [openSections, setOpenSections] = React.useState<ReadonlySet<SectionId>>(
    () => new Set<SectionId>(["personas"])
  );
  const [tileFocus, setTileFocus] = React.useState<TileFocus | null>(null);
  const toggleSection = (id: SectionId) => {
    const next = new Set(openSections);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
      const tile = SECTION_TILES[id];
      if (tile) setTileFocus((prev) => ({ tile, seq: (prev?.seq ?? 0) + 1 }));
    }
    setOpenSections(next);
  };
  /** Shows the fields that have errors, so the first one can take focus. */
  const revealErrors = (found: FieldErrors<IntentField>) => {
    const fields = Object.keys(found) as IntentField[];
    if (fields.length === 0) return;
    setOpenSections((prev) => new Set([...prev, ...fields.map(sectionOf)]));
  };

  const isDesktop = useIsDesktop();
  // Narrow screens have no room for the full sidebar next to the form.
  useSidebarMode(isDesktop ? "default" : "rail");
  /** Below 1024px the form and the preview are tabs instead of a split. */
  const [narrowTab, setNarrowTab] = React.useState<"edit" | "preview">("edit");
  const splitRef = React.useRef<HTMLDivElement | null>(null);
  const splitApi = React.useRef<GroupImperativeHandle | null>(null);
  const splitLayout = useDefaultLayout({ id: "design-intent-split", storage: safeLocalStorage });
  /** Double-click on the handle: back to the default width. */
  const resetSplit = React.useCallback(() => {
    const width = splitRef.current?.getBoundingClientRect().width;
    if (!width || !splitApi.current) return;
    const config = Math.min(50, Math.max(CONFIG_DEFAULT_PERCENT, (CONFIG_MIN_PX / width) * 100));
    splitApi.current.setLayout({ config, preview: 100 - config });
  }, []);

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
  const {
    preview,
    updating: previewUpdating,
    failed: previewFailed,
  } = useDesignSystemPreview(projectId, draft, loaded);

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
    revealErrors(invalid);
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
      revealErrors(server.fieldErrors);
      setServerError(server.formError);
      focusFirstError(INTENT_FIELD_ORDER);
    } finally {
      setIsSubmitting(false);
    }
  };

  const colorCount =
    COLOR_ROLES.filter((role) => colors[role] !== null).length + extras.length;
  const status: Record<SectionId, SectionStatus> = {
    personas: { done: personas.length > 0, count: String(personas.length) },
    "design-system": { done: Boolean(accessibilityStandard) },
    colors: {
      done: Boolean(colors.primary),
      count: colorCount > 1 ? `+${colorCount - 1}` : undefined,
    },
    typography: { done: true },
    icons: { done: true },
    ci: { done: Boolean(ciGuideline.trim()) },
    tone: {
      done: toneTags.length > 0 || Boolean(toneNotes.trim()),
      count: toneTags.length > 0 ? String(toneTags.length) : undefined,
    },
  };
  const statuses = Object.values(status);
  // The project's description counts as done: it was given with the project.
  const doneCount = 1 + statuses.filter((item) => item.done).length;

  const section = (id: SectionId, title: string, children: React.ReactNode) => (
    <IntentSection
      title={title}
      status={status[id]}
      open={openSections.has(id)}
      onToggle={() => toggleSection(id)}
    >
      {children}
    </IntentSection>
  );

  const configSection = (
    <section
      aria-label="Design intent"
      className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-background"
    >
      <header className="shrink-0 space-y-1 border-b border-border px-4 py-3">
        {isEditMode ? (
          <h1 className="font-heading text-lg font-medium text-foreground">Design intent</h1>
        ) : (
          <StepProgress currentStep={2} stepName="Design intent" />
        )}
        <p className="text-xs text-muted-foreground">
          {doneCount} of {statuses.length + 1} done. AI uses this for every A/B it builds, and you
          can change it later.
        </p>
      </header>

      {/* relative: absolutely positioned helpers (hidden selects, sr-only inputs) stay in here. */}
      <div className="@container relative min-h-0 flex-1 space-y-2 overflow-y-auto p-4">
        {/* Outside the form: the persona dialog has a form of its own. */}
        {section(
          "personas",
          "Personas",
          <PersonasSection projectId={projectId} personas={personas} onChange={setPersonas} />
        )}

        <form id="design-intent-form" onSubmit={handleSubmit} noValidate className="space-y-2">
          {section(
            "design-system",
            "Design system & accessibility",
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
            />
          )}

          {section(
            "colors",
            "Brand colours",
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">
                Give each colour a job. Only the primary colour is required.
              </p>
              <BrandColorsField
                values={colors}
                extras={extras}
                tokens={preview?.tokens ?? []}
                errors={errors as FieldErrors<ColorFieldId>}
                onChange={setColors}
                onExtrasChange={setExtras}
                onClearErrors={(ids) => ids.forEach(clearFieldError)}
              />
            </div>
          )}

          {section(
            "typography",
            "Typography",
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
          )}

          {section(
            "icons",
            "Icon set",
            <IconSetSection
              value={iconSet}
              error={errors["icon-set"]}
              onChange={(set) => {
                setChosenIconSet(set);
                clearFieldError("icon-set");
              }}
            />
          )}

          {section(
            "ci",
            "CI guideline",
            <CiGuidelineField
              value={ciGuideline}
              error={errors["ci-guideline"]}
              onChange={(value) => {
                setCiGuideline(value);
                clearFieldError("ci-guideline");
              }}
            />
          )}

          {section(
            "tone",
            "Tone of voice",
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
          )}
        </form>
      </div>

      <footer className="shrink-0 space-y-2 border-t border-border px-4 py-3">
        <FormAlert message={serverError} />
        <div className="flex items-center justify-between gap-2">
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
              {isSubmitting ? "Saving..." : isEditMode ? "Save design intent" : "Finish setup"}
            </span>
            <HugeIcon icon={isEditMode ? Tick02Icon : ArrowRight01Icon} size={16} />
          </Button>
        </div>
      </footer>
    </section>
  );

  const previewSection = (
    <IntentPreviewPane
      html={preview?.html ?? null}
      updating={previewUpdating}
      failed={previewFailed}
      focus={tileFocus}
    />
  );

  return (
    // Full height under the header; only the section list and the preview scroll.
    <div className="flex h-full w-full min-w-0 flex-col overflow-hidden">
      {isDesktop ? (
        <ResizablePanelGroup
          orientation="horizontal"
          id="design-intent-split"
          elementRef={splitRef}
          groupRef={splitApi}
          defaultLayout={splitLayout.defaultLayout}
          onLayoutChanged={splitLayout.onLayoutChanged}
          className="min-h-0 min-w-0 flex-1"
        >
          <ResizablePanel
            id="config"
            defaultSize={String(CONFIG_DEFAULT_PERCENT)}
            minSize={CONFIG_MIN_PX}
            maxSize="50"
            className="min-w-0"
          >
            {configSection}
          </ResizablePanel>
          <ResizableHandle
            withHandle
            onDoubleClick={resetSplit}
            title="Drag to resize. Double-click to reset."
          />
          <ResizablePanel id="preview" minSize="50" className="min-w-0">
            {previewSection}
          </ResizablePanel>
        </ResizablePanelGroup>
      ) : (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div
            role="tablist"
            aria-label="Design intent view"
            className="flex shrink-0 gap-1 border-b border-border px-4 py-2"
          >
            {(["edit", "preview"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={narrowTab === tab}
                onClick={() => setNarrowTab(tab)}
                className={cn(
                  "h-8 flex-1 cursor-pointer rounded-[10px] text-sm font-medium",
                  narrowTab === tab ? "bg-primary-subtle text-primary-text" : "text-muted-foreground"
                )}
              >
                {tab === "edit" ? "Edit" : "Preview"}
              </button>
            ))}
          </div>
          {/* Both stay mounted: typed input survives a switch, and the preview keeps its scroll. */}
          <div className="relative min-h-0 min-w-0 flex-1">
            <div className={cn("absolute inset-0", narrowTab !== "edit" && "invisible")}>
              {configSection}
            </div>
            <div className={cn("absolute inset-0", narrowTab !== "preview" && "invisible")}>
              {previewSection}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
