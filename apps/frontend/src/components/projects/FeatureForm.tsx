"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useStoryBreadcrumbs } from "@/components/layout/use-story-breadcrumbs";
import { parseFeatureDescription } from "@/lib/design-cycle";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  FieldError,
  FormAlert,
  FormField,
  fieldControlProps,
} from "@/components/ui/form-field";
import { useFieldErrors, type FieldErrors } from "@/lib/use-field-errors";
import { serverFieldErrors } from "@/lib/server-field-errors";
import { PersonaCombobox } from "@/components/projects/PersonaCombobox";
import { ScreenTagsInput, withScreens } from "@/components/projects/ScreenTagsInput";
import { HugeIcon } from "@/components/ui/huge-icon";
import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
} from "@hugeicons/core-free-icons";
import {
  createUserStory,
  updateUserStory,
  getUserStoryById,
  listPersonas,
  getDesignIntent,
  PersonaItem,
  DesignIntentDetail,
} from "@/lib/project-client";

interface FeatureFormProps {
  projectId: string;
  /** The feature being edited, or null for a new one. */
  featureId: string | null;
}

/** Fields that can show an error (their control ids), in page order. */
const FIELD_ORDER = [
  "feature-name",
  "problem-statement",
  "story-persona",
  "story-screens",
  "devices",
] as const;

type FeatureField = (typeof FIELD_ORDER)[number];

const DEVICE_OPTIONS = [
  { value: "DESKTOP", label: "Desktop" },
  { value: "MOBILE", label: "Mobile" },
];

/**
 * API property → the field that shows its error. `description` is composed
 * from several fields, so its errors go to the alert.
 */
const SERVER_FIELDS = {
  title: "feature-name",
  problemStatement: "problem-statement",
  personaIds: "story-persona",
} as const satisfies Record<string, FeatureField>;

/**
 * Describe or edit a feature and its scope (personas, screens, devices).
 * Saving opens the feature's page, where its scenarios are written.
 */
export function FeatureForm({ projectId, featureId: existingStoryId }: FeatureFormProps) {
  const router = useRouter();
  useStoryBreadcrumbs(projectId, existingStoryId, "story");

  const [name, setName] = React.useState("");
  // Optional narrative: As a... I want to... So that...
  const [role, setRole] = React.useState("");
  const [want, setWant] = React.useState("");
  const [benefit, setBenefit] = React.useState("");

  const [problemStatement, setProblemStatement] = React.useState("");

  // Personas & Devices & Screen Scope
  const [personas, setPersonas] = React.useState<PersonaItem[]>([]);
  const [personaLoad, setPersonaLoad] = React.useState<"loading" | "ready" | "failed">(
    "loading"
  );
  const [selectedPersonaIds, setSelectedPersonaIds] = React.useState<string[]>([]);
  const [devices, setDevices] = React.useState<string[]>(["DESKTOP", "MOBILE"]);
  const [screensList, setScreensList] = React.useState<string[]>([]);
  /** A screen name typed but not yet added; saving counts it. */
  const [screenDraft, setScreenDraft] = React.useState("");

  // Intent preview
  const [intent, setIntent] = React.useState<DesignIntentDetail | null>(null);

  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const { errors, setErrors, clearFieldError, focusFirstError } =
    useFieldErrors<FeatureField>();

  React.useEffect(() => {
    async function loadData() {
      try {
        const [personaList, intentDetail, existingStory] = await Promise.all([
          // Designer-written personas, plus AI-drafted ones only if this
          // story already targets them (so editing never drops them).
          listPersonas(projectId).catch(() => null),
          getDesignIntent(projectId).catch(() => null),
          existingStoryId ? getUserStoryById(projectId, existingStoryId).catch(() => null) : Promise.resolve(null),
        ]);
        const targeted = new Set(existingStory?.personaIds ?? []);
        setPersonas(
          (personaList ?? []).filter((p) => p.origin !== "AI" || targeted.has(p.id))
        );
        setPersonaLoad(personaList ? "ready" : "failed");
        setIntent(intentDetail);
        if (existingStory?.personaIds?.length) {
          setSelectedPersonaIds(existingStory.personaIds);
        }

        if (existingStory) {
          setName(existingStory.title);
          setProblemStatement(existingStory.problemStatement ?? "");
          const details = parseFeatureDescription(existingStory.description);
          // Stories from before features kept the narrative in their title.
          const formula = existingStory.title.match(
            /^As a (.*?),\s*I want to (.*?),\s*so that (.*)$/i
          );
          setRole(details.role || formula?.[1].trim() || "");
          setWant(details.want || formula?.[2].trim() || "");
          setBenefit(details.benefit || formula?.[3].trim() || "");
          if (details.devices.length > 0) setDevices(details.devices);
          if (details.screens.length > 0) setScreensList(details.screens);
        }
      } catch {
        // Ignored
      }
    }
    if (projectId) {
      loadData();
    }
  }, [projectId, existingStoryId]);

  const toggleDevice = (dev: string) => {
    clearFieldError("devices");
    setDevices((prev) =>
      prev.includes(dev) ? prev.filter((d) => d !== dev) : [...prev, dev]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    const invalid: FieldErrors<FeatureField> = {};
    if (!name.trim()) invalid["feature-name"] = "Give the feature a name.";
    if (!problemStatement.trim()) {
      invalid["problem-statement"] = "Describe the problem.";
    }
    // Only personas that still exist count (and are saved).
    const personaIds = selectedPersonaIds.filter((id) =>
      personas.some((p) => p.id === id)
    );
    if (personaIds.length === 0) {
      invalid["story-persona"] =
        personaLoad === "loading"
          ? "Personas are still loading. Try again in a moment."
          : personaLoad === "failed"
            ? "Couldn't load personas. Reload the page and try again."
            : personas.length === 0
              ? "Add a persona in design intent, then select it here."
              : "Select at least one persona.";
    }
    const screens = withScreens(screensList, screenDraft);
    setScreensList(screens);
    setScreenDraft("");
    if (screens.length === 0) invalid["story-screens"] = "Add at least one screen.";
    if (devices.length === 0) invalid.devices = "Select at least one device.";

    setErrors(invalid);
    setFormError(null);
    if (Object.keys(invalid).length > 0) {
      focusFirstError([...FIELD_ORDER]);
      return;
    }

    setIsSubmitting(true);

    try {
      const descriptionParts = [
        role.trim() && `Role: ${role.trim()}`,
        want.trim() && `Goal: ${want.trim()}`,
        benefit.trim() && `Benefit: ${benefit.trim()}`,
        `Devices: ${devices.join(", ")}`,
        `Screens: ${screens.join(", ")}`,
      ].filter(Boolean).join("\n");

      const payload = {
        title: name.trim(),
        description: descriptionParts,
        problemStatement: problemStatement.trim(),
        // Stored as real links, not in the description (which the LLM reads).
        personaIds,
      };

      if (existingStoryId) {
        const saved = await updateUserStory(projectId, existingStoryId, payload);
        router.push(`/projects/${projectId}/features/${saved.id}`);
      } else {
        // Replaces the form in history, so Back from the scenarios can't create a duplicate.
        const created = await createUserStory(projectId, payload);
        router.replace(`/projects/${projectId}/features/${created.id}`);
      }
    } catch (err: unknown) {
      const server = serverFieldErrors<FeatureField>(err, SERVER_FIELDS, {
        fallback: "Couldn't save the feature.",
        labels: { title: "Feature name", personaIds: "Persona" },
      });
      setErrors(server.fieldErrors);
      setFormError(server.formError);
      focusFirstError([...FIELD_ORDER]);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Color swatches from design intent
  const intentColors = [
    intent?.primaryColor,
    intent?.secondaryColor,
    intent?.accentColor,
  ].filter(Boolean) as string[];

  // Tone of voice tags
  const toneTags = intent?.toneOfVoice
    ? intent.toneOfVoice.split(",").map((t) => t.trim()).filter(Boolean)
    : ["Friendly", "Clear", "Helpful"];

  return (
    <div className="w-full p-10 flex flex-col gap-6">
      {/* Page Header matching Figma Node 815:14269 */}
      <div className="space-y-1.5">
        <h1 className="text-3xl sm:text-4xl font-heading font-medium tracking-tight text-foreground">
          {existingStoryId ? "Edit feature" : "New feature"}
        </h1>
        <p className="text-base text-muted-foreground leading-relaxed">
          One feature is one design cycle. Describe it here, then write the scenarios that show it works.
        </p>
      </div>

      <FormAlert message={formError} />

      <form onSubmit={handleSubmit} noValidate className="space-y-8">
        <div className="flex flex-col lg:flex-row gap-8 items-start">
          {/* Left Column matching Figma Node 815:14274 */}
          <div className="flex-1 space-y-6 w-full">
            <div className="rounded-[14px] border border-border bg-card p-6 shadow-xs space-y-4">
              <h2 className="text-xl font-heading font-medium text-foreground">
                Feature
              </h2>

              <FormField
                id="feature-name"
                label="Feature name"
                required
                error={errors["feature-name"]}
                className="space-y-2"
                labelClassName="text-sm font-medium text-foreground"
              >
                <Input
                  {...fieldControlProps("feature-name", errors["feature-name"])}
                  aria-required
                  placeholder="Book a study room"
                  maxLength={200}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    clearFieldError("feature-name");
                  }}
                  className="rounded-[10px]"
                />
              </FormField>

              <fieldset className="space-y-4">
                <legend className="text-sm text-muted-foreground">
                  Who it is for, in one sentence (optional)
                </legend>
                {(
                  [
                    ["story-role", "As a…", "student planning a group study session", role, setRole],
                    ["story-want", "I want to…", "see which rooms are free at the time I need", want, setWant],
                    ["story-benefit", "So that…", "I can book one without checking every room", benefit, setBenefit],
                  ] as const
                ).map(([id, label, placeholder, value, setValue]) => (
                  <FormField
                    key={id}
                    id={id}
                    label={label}
                    className="space-y-2"
                    labelClassName="text-sm font-medium text-foreground"
                  >
                    <Input
                      {...fieldControlProps(id, undefined)}
                      placeholder={placeholder}
                      value={value}
                      onChange={(e) => setValue(e.target.value)}
                      className="rounded-[10px]"
                    />
                  </FormField>
                ))}
              </fieldset>
            </div>

            {/* Card 2: Problem matching Figma Node 815:14276 */}
            <div className="rounded-[14px] border border-border bg-card p-6 shadow-xs space-y-4">
              <h2 className="text-xl font-heading font-medium text-foreground">
                Problem
              </h2>

              <div className="space-y-4">
                <FormField
                  id="problem-statement"
                  label="Problem statement"
                  required
                  error={errors["problem-statement"]}
                  className="space-y-2"
                  labelClassName="text-sm font-medium text-foreground"
                >
                  <Textarea
                    {...fieldControlProps("problem-statement", errors["problem-statement"])}
                    aria-required
                    rows={3}
                    placeholder="4 in 10 students who start a booking leave before they finish. They open each room one by one to see when it is free, and give up after the third or fourth room."
                    value={problemStatement}
                    onChange={(e) => {
                      setProblemStatement(e.target.value);
                      clearFieldError("problem-statement");
                    }}
                    className="rounded-[10px]"
                  />
                </FormField>

              </div>
            </div>

            {/* Card 3: Scope matching Figma Node 815:14277 */}
            <div className="rounded-[14px] border border-border bg-card p-6 shadow-xs space-y-5">
              <h2 className="text-xl font-heading font-medium text-foreground">
                Scope
              </h2>

              {/* Persona section matching Figma Node 815:14303 */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="story-persona" className="text-sm font-medium text-foreground">
                    Persona <span className="text-destructive">*</span>
                  </Label>
                  {selectedPersonaIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPersonaIds([]);
                        clearFieldError("story-persona");
                      }}
                      className="text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      Clear all
                    </button>
                  )}
                </div>

                {personaLoad === "ready" && personas.length === 0 ? (
                  <p
                    id="story-persona"
                    tabIndex={-1}
                    aria-describedby={
                      errors["story-persona"] ? "story-persona-error" : undefined
                    }
                    className="text-xs text-muted-foreground outline-none"
                  >
                    No personas defined in design intent.{" "}
                    <Link
                      href={`/projects/${projectId}/intent`}
                      className="underline hover:text-foreground"
                    >
                      Add persona
                    </Link>
                  </p>
                ) : (
                  <PersonaCombobox
                    id="story-persona"
                    personas={personas}
                    selectedIds={selectedPersonaIds}
                    onChange={(ids) => {
                      setSelectedPersonaIds(ids);
                      clearFieldError("story-persona");
                    }}
                    error={errors["story-persona"]}
                    disabled={personaLoad !== "ready"}
                    placeholder={
                      personaLoad === "loading"
                        ? "Loading personas..."
                        : personaLoad === "failed"
                          ? "Couldn't load personas"
                          : "Select personas..."
                    }
                  />
                )}
                <FieldError id="story-persona" error={errors["story-persona"]} />
              </div>

              {/* Screens in scope section matching Figma Node 815:14308 */}
              <div className="space-y-2">
                <Label htmlFor="story-screens" className="text-sm font-medium text-foreground">
                  Screens in scope <span className="text-destructive">*</span>
                </Label>
                <ScreenTagsInput
                  id="story-screens"
                  screens={screensList}
                  onChange={(screens) => {
                    setScreensList(screens);
                    clearFieldError("story-screens");
                  }}
                  draft={screenDraft}
                  onDraftChange={(draft) => {
                    setScreenDraft(draft);
                    if (draft) clearFieldError("story-screens");
                  }}
                  error={errors["story-screens"]}
                  describedBy="story-screens-hint"
                  placeholder="e.g. Find a room"
                />
                <p id="story-screens-hint" className="text-xs text-muted-foreground">
                  Type a screen name and press Enter or comma.
                </p>
                <FieldError id="story-screens" error={errors["story-screens"]} />
              </div>

              {/* Devices in scope section matching Figma Node 815:14315 */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5">
                  <span id="devices-label" className="text-sm font-medium leading-none text-foreground">
                    Devices <span className="text-destructive">*</span>
                  </span>
                  <span className="text-xs text-muted-foreground font-normal">
                    (select at least 1)
                  </span>
                </div>
                <div
                  id="devices"
                  role="group"
                  tabIndex={-1}
                  aria-labelledby="devices-label"
                  aria-describedby={errors.devices ? "devices-error" : undefined}
                  className="flex w-fit items-center gap-5 mt-1 rounded-[6px] outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  {DEVICE_OPTIONS.map((device) => {
                    const checkboxId = `device-${device.value.toLowerCase()}`;
                    return (
                      <div key={device.value} className="flex items-center gap-2">
                        <Checkbox
                          id={checkboxId}
                          checked={devices.includes(device.value)}
                          onCheckedChange={() => toggleDevice(device.value)}
                          aria-invalid={errors.devices ? true : undefined}
                          className="border-border bg-card cursor-pointer data-[state=checked]:border-[#9ae600] data-[state=checked]:bg-[#ecfccb] data-[state=checked]:text-[#497d00] dark:data-[state=checked]:bg-[#ecfccb]"
                        />
                        <Label
                          htmlFor={checkboxId}
                          className="text-sm font-medium text-foreground cursor-pointer"
                        >
                          {device.label}
                        </Label>
                      </div>
                    );
                  })}
                </div>
                <FieldError id="devices" error={errors.devices} />
                <p className="text-xs text-muted-foreground pt-1">
                  AI builds A and B for each device you pick.
                </p>
              </div>
            </div>
          </div>

          {/* Right Column matching Figma Node 815:14278 */}
          <div className="w-full lg:w-[400px] shrink-0 space-y-4 lg:sticky lg:top-6 self-start">
            {/* Card 1: Tips for a better A/B matching Figma Node 815:14279 */}
            <div className="rounded-[14px] border border-border bg-card p-6 shadow-xs space-y-3">
              <h3 className="font-heading font-medium text-xl text-foreground">
                Tips for a better A/B
              </h3>
              <div className="space-y-2.5 text-sm text-muted-foreground">
                <p>-  Describe one problem, not a feature list.</p>
                <p>- Use numbers you already have (drop-off, time).</p>
                <p>- Name the screens so AI keeps the scope small.</p>
              </div>
            </div>

            {/* Card 2: From design intent matching Figma Node 815:14280 */}
            <div className="rounded-[14px] border border-border bg-card p-6 shadow-xs space-y-4">
              <h3 className="font-heading font-medium text-xl text-foreground">
                From design intent
              </h3>

              <div className="space-y-3.5">
                {/* Design system */}
                <div className="space-y-1.5">
                  <span className="text-xs text-muted-foreground block">
                    Design system
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="rounded-[10px] border border-border px-2 py-0.5 text-xs font-medium text-foreground">
                      {intent?.designSystem === "MUI" ? "MUI" : "shadcn"}
                    </span>
                    <span className="rounded-[10px] border border-border px-2 py-0.5 text-xs font-medium text-foreground">
                      {intent?.designStandards?.[0] || "WCAG 2.2 AA"}
                    </span>
                  </div>
                </div>

                {/* Brand colours */}
                <div className="space-y-1.5">
                  <span className="text-xs text-muted-foreground block">
                    Brand colours
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {(intentColors.length > 0
                      ? intentColors
                      : ["#F2652A", "#FFB81C", "#1E1E1E"]
                    ).map((col, idx) => (
                      <div
                        key={idx}
                        className="rounded-[6px] border border-border px-2 py-0.5 flex items-center gap-1.5 text-xs font-mono uppercase bg-card"
                      >
                        <span
                          className="h-3 w-3 rounded-[3px] border border-border/50 block shrink-0"
                          style={{ backgroundColor: col }}
                        />
                        <span>{col}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Tone of voice */}
                <div className="space-y-1.5">
                  <span className="text-xs text-muted-foreground block">
                    Tone of voice
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {toneTags.map((tag, idx) => (
                      <span
                        key={idx}
                        className="rounded-[10px] bg-muted px-2 py-0.5 text-xs font-medium text-foreground"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <Button
                variant="outline"
                asChild
                className="w-full rounded-[10px] h-8 text-xs font-medium border-border cursor-pointer hover:bg-muted"
              >
                <Link href={`/projects/${projectId}/intent`}>
                  <span>Edit design intent</span>
                </Link>
              </Button>
            </div>
          </div>
        </div>

        {/* Footer Navigation matching Figma Node 815:14281 */}
        <div className="flex items-center justify-between pt-4 border-t border-border">
          <Button
            type="button"
            variant="ghost"
            asChild
            className="rounded-[10px] h-8 px-3 font-medium text-sm text-foreground hover:bg-muted cursor-pointer"
          >
            <Link
              href={
                existingStoryId
                  ? `/projects/${projectId}/features/${existingStoryId}`
                  : `/projects/${projectId}/features`
              }
            >
              <HugeIcon icon={ArrowLeft01Icon} size={16} />
              <span>Back</span>
            </Link>
          </Button>

          <Button
            type="submit"
            disabled={isSubmitting}
            className="gap-2 rounded-[10px] h-8 px-4 font-medium text-sm bg-[#9ae600] text-[#35530e] hover:bg-[#8ee000] cursor-pointer shadow-2xs"
          >
            <span>
              {isSubmitting ? "Saving..." : existingStoryId ? "Save feature" : "Save and add scenarios"}
            </span>
            <HugeIcon icon={ArrowRight01Icon} size={16} />
          </Button>
        </div>
      </form>
    </div>
  );
}
