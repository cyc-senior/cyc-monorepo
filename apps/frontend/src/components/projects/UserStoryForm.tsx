"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useStoryBreadcrumbs } from "@/components/layout/use-story-breadcrumbs";
import Link from "next/link";
import { Button } from "@/components/ui/button";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { HugeIcon } from "@/components/ui/huge-icon";
import {
  Tick01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Add01Icon,
  Cancel01Icon,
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

interface UserStoryFormProps {
  projectId: string;
  /** The story being edited (`/stories/{storyId}`), or null for a new one. */
  storyId: string | null;
}

/** Fields that can show an error (their control ids), in page order. */
const FIELD_ORDER = [
  "story-role",
  "story-want",
  "story-benefit",
  "problem-statement",
  "success-metric",
  "story-persona",
  "devices",
] as const;

type StoryField = (typeof FIELD_ORDER)[number];

/**
 * API property → the field that shows its error. `title` and `description` are
 * composed from several fields, so their errors go to the alert.
 */
const SERVER_FIELDS = {
  problemStatement: "problem-statement",
  acceptanceCriteria: "success-metric",
  personaIds: "story-persona",
} as const satisfies Record<string, StoryField>;

/**
 * Write or edit a user story and its Scope (personas, screens, devices).
 * Used by `/stories/new` and `/stories/{storyId}`; "Next" opens the story's
 * Review prompt at `/stories/{storyId}/prompt`.
 */
export function UserStoryForm({ projectId, storyId: existingStoryId }: UserStoryFormProps) {
  const router = useRouter();
  useStoryBreadcrumbs(projectId, existingStoryId, "story");

  // Story formula: As a... I want to... So that...
  const [role, setRole] = React.useState("");
  const [want, setWant] = React.useState("");
  const [benefit, setBenefit] = React.useState("");

  // Problem & success measure
  const [problemStatement, setProblemStatement] = React.useState("");
  const [successMetric, setSuccessMetric] = React.useState("");

  // Personas & Devices & Screen Scope
  const [personas, setPersonas] = React.useState<PersonaItem[]>([]);
  const [selectedPersonaIds, setSelectedPersonaIds] = React.useState<string[]>([]);
  const [devices, setDevices] = React.useState<string[]>(["DESKTOP", "MOBILE"]);
  const [screensList, setScreensList] = React.useState<string[]>([]);
  const [newScreenInput, setNewScreenInput] = React.useState("");

  // Intent preview
  const [intent, setIntent] = React.useState<DesignIntentDetail | null>(null);

  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const { errors, setErrors, clearFieldError, focusFirstError } =
    useFieldErrors<StoryField>();

  React.useEffect(() => {
    async function loadData() {
      try {
        const [personaList, intentDetail, existingStory] = await Promise.all([
          // Designer-written personas, plus AI-drafted ones only if this
          // story already targets them (so editing never drops them).
          listPersonas(projectId).catch(() => []),
          getDesignIntent(projectId).catch(() => null),
          existingStoryId ? getUserStoryById(projectId, existingStoryId).catch(() => null) : Promise.resolve(null),
        ]);
        const targeted = new Set(existingStory?.personaIds ?? []);
        setPersonas(personaList.filter((p) => p.origin !== "AI" || targeted.has(p.id)));
        setIntent(intentDetail);
        if (existingStory?.personaIds?.length) {
          setSelectedPersonaIds(existingStory.personaIds);
        }

        if (existingStory) {
          if (existingStory.problemStatement) {
            setProblemStatement(existingStory.problemStatement);
          }
          if (existingStory.acceptanceCriteria) {
            setSuccessMetric(existingStory.acceptanceCriteria);
          }

          // Parse formula: "As a {role}, I want to {want}, so that {benefit}"
          const formulaMatch = existingStory.title.match(
            /^As a (.*?),\s*I want to (.*?),\s*so that (.*)$/i
          );
          if (formulaMatch) {
            setRole(formulaMatch[1].trim());
            setWant(formulaMatch[2].trim());
            setBenefit(formulaMatch[3].trim());
          } else {
            setWant(existingStory.title);
          }

          // Parse description lines for Scope: Devices, Screens (personas are links)
          if (existingStory.description) {
            const lines = existingStory.description.split("\n");
            for (const line of lines) {
              const trimmed = line.trim();
              if (trimmed.startsWith("Role:") && !formulaMatch) {
                setRole(trimmed.replace(/^Role:\s*/, "").trim());
              } else if (trimmed.startsWith("Goal:") && !formulaMatch) {
                setWant(trimmed.replace(/^Goal:\s*/, "").trim());
              } else if (trimmed.startsWith("Benefit:") && !formulaMatch) {
                setBenefit(trimmed.replace(/^Benefit:\s*/, "").trim());
              } else if (trimmed.startsWith("Devices:")) {
                const devs = trimmed
                  .replace(/^Devices:\s*/, "")
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean);
                if (devs.length > 0) {
                  setDevices(devs);
                }
              } else if (trimmed.startsWith("Screens:")) {
                const scrs = trimmed
                  .replace(/^Screens:\s*/, "")
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean);
                if (scrs.length > 0) {
                  setScreensList(scrs);
                }
              }
            }
          }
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

  const togglePersona = (id: string) => {
    clearFieldError("story-persona");
    setSelectedPersonaIds((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  };

  const handleAddScreen = (e: React.FormEvent) => {
    e.preventDefault();
    const val = newScreenInput.trim();
    if (val && !screensList.includes(val)) {
      setScreensList((prev) => [...prev, val]);
      setNewScreenInput("");
    }
  };

  const handleRemoveScreen = (screen: string) => {
    setScreensList((prev) => prev.filter((s) => s !== screen));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const invalid: FieldErrors<StoryField> = {};
    if (!role.trim()) invalid["story-role"] = "Enter who the user is.";
    if (!want.trim()) invalid["story-want"] = "Enter what they want to do.";
    if (!benefit.trim()) invalid["story-benefit"] = "Enter why they want it.";
    if (!problemStatement.trim()) {
      invalid["problem-statement"] = "Describe the problem.";
    }
    if (devices.length === 0) invalid.devices = "Select at least one device.";

    setErrors(invalid);
    setFormError(null);
    if (Object.keys(invalid).length > 0) {
      focusFirstError([...FIELD_ORDER]);
      return;
    }

    setIsSubmitting(true);

    try {
      const storyTitle = `As a ${role.trim()}, I want to ${want.trim()}, so that ${benefit.trim()}`;
      const descriptionParts = [
        `Role: ${role.trim()}`,
        `Goal: ${want.trim()}`,
        `Benefit: ${benefit.trim()}`,
        devices.length > 0 ? `Devices: ${devices.join(", ")}` : "",
        screensList.length > 0 ? `Screens: ${screensList.join(", ")}` : "",
      ].filter(Boolean).join("\n");

      const storyPayload = {
        title: storyTitle.length > 200 ? storyTitle.slice(0, 197) + "..." : storyTitle,
        description: descriptionParts,
        problemStatement: problemStatement.trim(),
        acceptanceCriteria: successMetric.trim() || undefined,
        // Stored as real links, not in the description (which the LLM reads).
        personaIds: selectedPersonaIds,
      };

      const storyId = existingStoryId
        ? (await updateUserStory(projectId, existingStoryId, storyPayload)).id
        : (await createUserStory(projectId, storyPayload)).id;

      // A new story's history entry becomes its edit page, so Back from the
      // Review prompt edits this story instead of creating a duplicate.
      // (Rewrites the entry only; Next.js keeps native history calls in sync.)
      if (!existingStoryId && typeof window !== "undefined") {
        window.history.replaceState(null, "", `/projects/${projectId}/stories/${storyId}`);
      }

      // Proceed to Screen 16: Review structured prompt
      router.push(`/projects/${projectId}/stories/${storyId}/prompt`);
    } catch (err: unknown) {
      const server = serverFieldErrors<StoryField>(err, SERVER_FIELDS, {
        fallback: "Couldn't save the story.",
        labels: { acceptanceCriteria: "Success measure", personaIds: "Persona" },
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
          User story & problem statement
        </h1>
        <p className="text-base text-muted-foreground leading-relaxed">
          One user story is one design cycle. AI turns this into a structured prompt you review next.
        </p>
      </div>

      <FormAlert message={formError} />

      <form onSubmit={handleSubmit} noValidate className="space-y-8">
        <div className="flex flex-col lg:flex-row gap-8 items-start">
          {/* Left Column matching Figma Node 815:14274 */}
          <div className="flex-1 space-y-6 w-full">
            {/* Card 1: User story matching Figma Node 815:14275 */}
            <div className="rounded-[14px] border border-border bg-card p-6 shadow-xs space-y-4">
              <h2 className="text-xl font-heading font-medium text-foreground">
                User story
              </h2>

              <div className="space-y-4">
                <FormField
                  id="story-role"
                  label="As a…"
                  required
                  error={errors["story-role"]}
                  className="space-y-2"
                  labelClassName="text-sm font-medium text-foreground"
                >
                  <Input
                    {...fieldControlProps("story-role", errors["story-role"])}
                    aria-required
                    placeholder="student planning a group study session"
                    value={role}
                    onChange={(e) => {
                      setRole(e.target.value);
                      clearFieldError("story-role");
                    }}
                    className="rounded-[10px]"
                  />
                </FormField>

                <FormField
                  id="story-want"
                  label="I want to…"
                  required
                  error={errors["story-want"]}
                  className="space-y-2"
                  labelClassName="text-sm font-medium text-foreground"
                >
                  <Input
                    {...fieldControlProps("story-want", errors["story-want"])}
                    aria-required
                    placeholder="see which rooms are free at the time I need"
                    value={want}
                    onChange={(e) => {
                      setWant(e.target.value);
                      clearFieldError("story-want");
                    }}
                    className="rounded-[10px]"
                  />
                </FormField>

                <FormField
                  id="story-benefit"
                  label="So that…"
                  required
                  error={errors["story-benefit"]}
                  className="space-y-2"
                  labelClassName="text-sm font-medium text-foreground"
                >
                  <Input
                    {...fieldControlProps("story-benefit", errors["story-benefit"])}
                    aria-required
                    placeholder="I can book one without checking every room"
                    value={benefit}
                    onChange={(e) => {
                      setBenefit(e.target.value);
                      clearFieldError("story-benefit");
                    }}
                    className="rounded-[10px]"
                  />
                </FormField>
              </div>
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

                <FormField
                  id="success-metric"
                  label="Success measure"
                  error={errors["success-metric"]}
                  className="space-y-2"
                  labelClassName="text-sm font-medium text-foreground"
                >
                  <Input
                    {...fieldControlProps("success-metric", errors["success-metric"])}
                    placeholder="Book a room for a set time in under 60 seconds without help"
                    value={successMetric}
                    onChange={(e) => {
                      setSuccessMetric(e.target.value);
                      clearFieldError("success-metric");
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
                    Persona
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

                {personas.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No personas defined in design intent.{" "}
                    <Link
                      href={`/projects/${projectId}/intent`}
                      className="underline hover:text-foreground"
                    >
                      Add persona
                    </Link>
                  </p>
                ) : (
                  <div className="space-y-2 pt-1">
                    <Select
                      value=""
                      onValueChange={(val) => {
                        if (val && !selectedPersonaIds.includes(val)) {
                          setSelectedPersonaIds((prev) => [...prev, val]);
                          clearFieldError("story-persona");
                        }
                      }}
                    >
                      <SelectTrigger
                        {...fieldControlProps("story-persona", errors["story-persona"])}
                        className="w-full h-10 rounded-[10px] text-sm bg-background"
                      >
                        <SelectValue placeholder="Select personas..." />
                      </SelectTrigger>
                      <SelectContent>
                        {personas.map((p) => {
                          const isAlreadySelected = selectedPersonaIds.includes(p.id);
                          return (
                            <SelectItem
                              key={p.id}
                              value={p.id}
                              disabled={isAlreadySelected}
                            >
                              <span className="font-medium">{p.name}</span>
                              {p.age ? ` (${p.age} y/o)` : ""}
                              {p.shortDescription ? ` - ${p.shortDescription}` : ""}
                              {isAlreadySelected ? " (selected)" : ""}
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>

                    {/* Selected Personas Badges */}
                    {selectedPersonaIds.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {selectedPersonaIds.map((id) => {
                          const p = personas.find((item) => item.id === id);
                          if (!p) return null;
                          return (
                            <span
                              key={p.id}
                              className="rounded-[10px] bg-[#ecfccb] text-[#4d7c0f] border border-[#d9f99d] px-2.5 py-1 text-xs font-medium flex items-center gap-1.5 shadow-2xs"
                            >
                              <span>
                                {p.name}
                                {p.age ? `, ${p.age}` : ""}
                              </span>
                              <button
                                type="button"
                                onClick={() => togglePersona(p.id)}
                                className="text-[#4d7c0f] hover:text-destructive cursor-pointer"
                                title="Remove persona"
                              >
                                <HugeIcon icon={Cancel01Icon} size={12} />
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
                <FieldError id="story-persona" error={errors["story-persona"]} />
              </div>

              {/* Screens in scope section matching Figma Node 815:14308 */}
              <div className="space-y-2">
                <Label className="text-sm font-medium text-foreground">
                  Screens in scope
                </Label>
                <div className="space-y-2 pt-1">
                  {/* Screen input form directly visible */}
                  <div className="flex items-center gap-2">
                    <Input
                      type="text"
                      placeholder="e.g. Find a room, Booking confirmed"
                      value={newScreenInput}
                      onChange={(e) => setNewScreenInput(e.target.value)}
                      className="h-9 text-sm rounded-[10px] flex-1"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddScreen(e);
                        }
                      }}
                    />
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleAddScreen}
                      disabled={!newScreenInput.trim()}
                      className="h-9 px-3 text-xs rounded-[10px] gap-1 cursor-pointer"
                    >
                      <HugeIcon icon={Add01Icon} size={14} />
                      <span>Add screen</span>
                    </Button>
                  </div>

                  {screensList.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {screensList.map((screen) => (
                        <span
                          key={screen}
                          className="rounded-[10px] bg-muted px-2.5 py-1 text-xs font-medium text-foreground flex items-center gap-1.5"
                        >
                          <span>{screen}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveScreen(screen)}
                            className="text-muted-foreground hover:text-foreground cursor-pointer"
                            title="Remove screen"
                          >
                            <HugeIcon icon={Cancel01Icon} size={12} />
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      No screens added yet. Type a screen name above and press Add or Enter.
                    </p>
                  )}
                </div>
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
                  {/* Desktop Checkbox */}
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={devices.includes("DESKTOP")}
                    aria-invalid={errors.devices ? true : undefined}
                    onClick={() => toggleDevice("DESKTOP")}
                    className="flex items-center gap-2 text-sm font-medium text-foreground cursor-pointer select-none"
                  >
                    <span
                      className={`h-4 w-4 rounded border flex items-center justify-center transition-colors ${
                        devices.includes("DESKTOP")
                          ? "bg-[#ecfccb] border-[#9ae600] text-[#497d00]"
                          : errors.devices
                          ? "border-destructive bg-card"
                          : "border-border bg-card"
                      }`}
                    >
                      {devices.includes("DESKTOP") && (
                        <HugeIcon icon={Tick01Icon} size={12} />
                      )}
                    </span>
                    <span>Desktop</span>
                  </button>

                  {/* Mobile Checkbox */}
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={devices.includes("MOBILE")}
                    aria-invalid={errors.devices ? true : undefined}
                    onClick={() => toggleDevice("MOBILE")}
                    className="flex items-center gap-2 text-sm font-medium text-foreground cursor-pointer select-none"
                  >
                    <span
                      className={`h-4 w-4 rounded border flex items-center justify-center transition-colors ${
                        devices.includes("MOBILE")
                          ? "bg-[#ecfccb] border-[#9ae600] text-[#497d00]"
                          : errors.devices
                          ? "border-destructive bg-card"
                          : "border-border bg-card"
                      }`}
                    >
                      {devices.includes("MOBILE") && (
                        <HugeIcon icon={Tick01Icon} size={12} />
                      )}
                    </span>
                    <span>Mobile</span>
                  </button>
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
            <Link href={`/projects/${projectId}/stories`}>
              <HugeIcon icon={ArrowLeft01Icon} size={16} />
              <span>Back</span>
            </Link>
          </Button>

          <Button
            type="submit"
            disabled={isSubmitting}
            className="gap-2 rounded-[10px] h-8 px-4 font-medium text-sm bg-[#9ae600] text-[#35530e] hover:bg-[#8ee000] cursor-pointer shadow-2xs"
          >
            <span>{isSubmitting ? "Drafting..." : "Draft structured prompt"}</span>
            <HugeIcon icon={ArrowRight01Icon} size={16} />
          </Button>
        </div>
      </form>
    </div>
  );
}
