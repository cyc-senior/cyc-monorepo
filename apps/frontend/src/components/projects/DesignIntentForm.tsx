"use client";

import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  FieldError,
  FormAlert,
  FormField,
  fieldControlProps,
} from "@/components/ui/form-field";
import { useFieldErrors, type FieldErrors } from "@/lib/use-field-errors";
import { serverFieldErrors } from "@/lib/server-field-errors";
import { ColorPicker } from "@/components/ui/color-picker";
import { HugeIcon } from "@/components/ui/huge-icon";
import {
  Tick02Icon,
  MinusSignIcon,
  Alert02Icon,
  Add01Icon,
  Upload01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Cancel01Icon,
  Delete02Icon,
  File01Icon,
} from "@hugeicons/core-free-icons";
import {
  getDesignIntent,
  putDesignIntent,
  listPersonas,
  createPersona,
  deletePersona,
  PersonaItem,
} from "@/lib/project-client";

export interface DesignIntentFormProps {
  projectId: string;
  /** "setup": step 2 of the new-project wizard. "edit": changing it later. */
  mode: "setup" | "edit";
  /** Called after a successful save (go to the next step, or back). */
  onSaved: () => void;
  /** Where the Back button goes. */
  backHref: string;
}

const HEX_PATTERN = /^#[0-9A-Fa-f]{6}$/;

/** The first three swatches are saved: primary, secondary and accent. */
const COLOR_FIELDS = ["brand-color-0", "brand-color-1", "brand-color-2"] as const;

/** Main form fields (their control ids), in page order. */
const INTENT_FIELD_ORDER = [
  "design-system",
  "accessibility",
  ...COLOR_FIELDS,
  "ci-guideline",
  "tone-of-voice",
  "tone-notes",
] as const;

type IntentField = (typeof INTENT_FIELD_ORDER)[number];

/** API property → the field that shows its error. */
const INTENT_SERVER_FIELDS: Record<string, IntentField> = {
  designSystem: "design-system",
  designStandards: "accessibility",
  primaryColor: "brand-color-0",
  secondaryColor: "brand-color-1",
  accentColor: "brand-color-2",
  brandGuidelines: "ci-guideline",
  toneOfVoice: "tone-of-voice",
  statement: "tone-notes",
};

const INTENT_LABELS = {
  designSystem: "Design system",
  designStandards: "Accessibility standard",
  brandGuidelines: "CI guideline",
  toneOfVoice: "Tone of voice",
  statement: "Notes",
};

/** "Add persona" dialog fields (their control ids), in page order. */
const PERSONA_FIELD_ORDER = [
  "persona-name",
  "persona-age",
  "persona-desc",
  "persona-behaviors",
  "persona-frustrations",
  "persona-goals",
  "persona-tasks",
] as const;

type PersonaField = (typeof PERSONA_FIELD_ORDER)[number];

const PERSONA_SERVER_FIELDS: Record<string, PersonaField> = {
  name: "persona-name",
  age: "persona-age",
  shortDescription: "persona-desc",
  behavioralConsiderations: "persona-behaviors",
  frustrations: "persona-frustrations",
  goals: "persona-goals",
  tasks: "persona-tasks",
};

/**
 * The design intent form (personas, UI library, accessibility, brand colours,
 * CI guideline, tone of voice) shared by the setup wizard and the edit page.
 * The page around it owns the header, so the mode is known from the route
 * instead of guessed after the intent loads.
 */
export function DesignIntentForm({ projectId, mode, onSaved, backHref }: DesignIntentFormProps) {

  // Form states
  const [designSystem, setDesignSystem] = React.useState<"SHADCN" | "MUI">("SHADCN");
  const [accessibilityStandard, setAccessibilityStandard] = React.useState("WCAG 2.2 AA");
  const [brandColors, setBrandColors] = React.useState<string[]>([]);
  const [ciGuideline, setCiGuideline] = React.useState("");
  const [toneTags, setToneTags] = React.useState<string[]>([]);
  const [newTagInput, setNewTagInput] = React.useState("");
  const [isAddingTag, setIsAddingTag] = React.useState(false);
  const [toneNotes, setToneNotes] = React.useState("");

  const [personas, setPersonas] = React.useState<PersonaItem[]>([]);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const { errors, setErrors, clearFieldError, focusFirstError } =
    useFieldErrors<IntentField>();
  const isEditMode = mode === "edit";

  // Modal 12C: Add brand colour State matching Figma Node 915:20674
  const [isAddColorModalOpen, setIsAddColorModalOpen] = React.useState(false);
  const [customHex, setCustomHex] = React.useState("#1A73E8");
  const hexError = HEX_PATTERN.test(customHex)
    ? undefined
    : "Must be a 6-digit hex color like #1A73E8";

  // Modal 12D: Upload CI guideline State matching Figma Node 916:20544
  const [isUploadCiModalOpen, setIsUploadCiModalOpen] = React.useState(false);
  const [pendingCiFile, setPendingCiFile] = React.useState<File | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const modalFileInputRef = React.useRef<HTMLInputElement | null>(null);

  // Modal 12A: Add Persona State matching Figma Node 815:10541
  const [isPersonaModalOpen, setIsPersonaModalOpen] = React.useState(false);
  const [personaName, setPersonaName] = React.useState("");
  const [personaAge, setPersonaAge] = React.useState("");
  const [personaDesc, setPersonaDesc] = React.useState("");
  const [personaBehaviors, setPersonaBehaviors] = React.useState("");
  const [personaFrustrations, setPersonaFrustrations] = React.useState("");
  const [personaGoals, setPersonaGoals] = React.useState("");
  const [personaTasks, setPersonaTasks] = React.useState("");
  const [personaModalError, setPersonaModalError] = React.useState<string | null>(null);
  const [isSavingPersona, setIsSavingPersona] = React.useState(false);
  const {
    errors: personaErrors,
    setErrors: setPersonaErrors,
    clearFieldError: clearPersonaError,
    focusFirstError: focusFirstPersonaError,
  } = useFieldErrors<PersonaField>();

  React.useEffect(() => {
    async function loadData() {
      try {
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
          if (intent.primaryColor) {
            const colors = [
              intent.primaryColor,
              intent.secondaryColor || "#0F172A",
              intent.accentColor || "#F59E0B",
            ].filter(Boolean) as string[];
            setBrandColors(colors);
          }
          if (intent.designSystem) {
            setDesignSystem(intent.designSystem === "MUI" ? "MUI" : "SHADCN");
          }
          if (intent.designStandards && intent.designStandards.length > 0) {
            setAccessibilityStandard(intent.designStandards[0]);
          }
        }
        setPersonas(personaList);
      } catch {
        // Ignored
      }
    }
    if (projectId) {
      loadData();
    }
  }, [projectId]);

  const handleColorChange = (index: number, newColor: string) => {
    const field = COLOR_FIELDS[index];
    if (field) clearFieldError(field);
    setBrandColors((prev) => {
      const updated = [...prev];
      updated[index] = newColor;
      return updated;
    });
  };

  const handleRemoveColor = (index: number) => {
    setBrandColors((prev) => prev.filter((_, i) => i !== index));
    // The swatches after this one move up a place, and so do their errors.
    setErrors((prev) => {
      const next = { ...prev };
      COLOR_FIELDS.forEach((field, i) => {
        if (i < index) return;
        const following = prev[COLOR_FIELDS[i + 1]];
        if (following) next[field] = following;
        else delete next[field];
      });
      return next;
    });
  };

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    const tag = newTagInput.trim();
    if (tag && !toneTags.includes(tag)) {
      setToneTags((prev) => [...prev, tag]);
      clearFieldError("tone-of-voice");
    }
    setNewTagInput("");
    setIsAddingTag(false);
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setToneTags((prev) => prev.filter((t) => t !== tagToRemove));
    clearFieldError("tone-of-voice");
  };

  const openPersonaModal = () => {
    setPersonaErrors({});
    setPersonaModalError(null);
    setIsPersonaModalOpen(true);
  };

  const handleCreatePersona = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingPersona) return;
    const shortDesc = personaDesc.trim();
    const age = personaAge.trim();
    const invalid: FieldErrors<PersonaField> = {};
    if (!personaName.trim()) invalid["persona-name"] = "Persona name is required.";
    if (age && !(/^\d+$/.test(age) && Number(age) >= 1 && Number(age) <= 120)) {
      invalid["persona-age"] = "Enter an age from 1 to 120.";
    }
    if (!shortDesc) invalid["persona-desc"] = "Short description is required.";

    setPersonaErrors(invalid);
    setPersonaModalError(null);
    if (Object.keys(invalid).length > 0) {
      focusFirstPersonaError([...PERSONA_FIELD_ORDER]);
      return;
    }
    setIsSavingPersona(true);

    try {
      const behaviorsList = personaBehaviors.split("\n").map((s) => s.trim()).filter(Boolean);
      const frustrationsList = personaFrustrations.split("\n").map((s) => s.trim()).filter(Boolean);
      const goalsList = personaGoals.split("\n").map((s) => s.trim()).filter(Boolean);
      const tasksList = personaTasks.split("\n").map((s) => s.trim()).filter(Boolean);

      const created = await createPersona(projectId, {
        name: personaName.trim(),
        age: age ? Number(age) : undefined,
        shortDescription: shortDesc,
        behavioralConsiderations: behaviorsList.length > 0 ? behaviorsList : undefined,
        frustrations: frustrationsList.length > 0 ? frustrationsList : undefined,
        goals: goalsList.length > 0 ? goalsList : undefined,
        tasks: tasksList.length > 0 ? tasksList : undefined,
      });

      setPersonas((prev) => [...prev, created]);
      setIsPersonaModalOpen(false);
      setPersonaName("");
      setPersonaAge("");
      setPersonaDesc("");
      setPersonaBehaviors("");
      setPersonaFrustrations("");
      setPersonaGoals("");
      setPersonaTasks("");
    } catch (err: unknown) {
      const server = serverFieldErrors(err, PERSONA_SERVER_FIELDS, {
        fallback: "Couldn't add the persona.",
      });
      setPersonaErrors(server.fieldErrors);
      setPersonaModalError(server.formError);
      focusFirstPersonaError([...PERSONA_FIELD_ORDER]);
    } finally {
      setIsSavingPersona(false);
    }
  };

  const handleDeletePersona = async (personaId: string) => {
    try {
      await deletePersona(projectId, personaId);
      setPersonas((prev) => prev.filter((p) => p.id !== personaId));
    } catch {
      // Ignored
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const invalid: FieldErrors<IntentField> = {};
    COLOR_FIELDS.forEach((field, i) => {
      const color = brandColors[i];
      if (color !== undefined && !HEX_PATTERN.test(color)) {
        invalid[field] = "Not a valid hex color. Click the swatch to pick one.";
      }
    });
    setErrors(invalid);
    setServerError(null);
    if (Object.keys(invalid).length > 0) {
      focusFirstError([...INTENT_FIELD_ORDER]);
      return;
    }
    setIsSubmitting(true);

    try {
      await putDesignIntent(projectId, {
        statement: toneNotes.trim() || undefined,
        designSystem: designSystem === "MUI" ? "MUI" : "SHADCN",
        designStandards: accessibilityStandard ? [accessibilityStandard] : ["WCAG 2.1 AA"],
        designGuidelines: undefined,
        // Colors not picked yet get defaults; the API requires all three.
        primaryColor: brandColors[0] ?? "#1A73E8",
        secondaryColor: brandColors[1] ?? "#0F172A",
        accentColor: brandColors[2] ?? "#F59E0B",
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
      focusFirstError([...INTENT_FIELD_ORDER]);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Checklist completion states
  const isPersonasCompleted = personas.length > 0;
  const isDesignSystemCompleted = Boolean(designSystem);
  const isAccessibilityCompleted = Boolean(accessibilityStandard);
  const isBrandColoursCompleted = brandColors.length > 0;
  const isCiGuidelineCompleted = ciGuideline.trim().length > 0;
  const isToneOfVoiceCompleted = toneTags.length > 0 || toneNotes.trim().length > 0;

  const hasMissingItems =
    !isPersonasCompleted ||
    !isDesignSystemCompleted ||
    !isAccessibilityCompleted ||
    !isBrandColoursCompleted ||
    !isCiGuidelineCompleted ||
    !isToneOfVoiceCompleted;

  return (
    <div className="space-y-8">
      <FormAlert message={serverError} />

      <form onSubmit={handleSubmit} noValidate className="space-y-8">
        {/* Columns matching Figma Node 815:10130 */}
        <div className="flex flex-col lg:flex-row gap-8 items-start">
          {/* Left Column (Forms) matching Figma Node 815:10131 */}
          <div className="flex-1 w-full space-y-4">
            {/* Personas Card matching Figma Node 815:10132 / 815:10838 */}
            <div className="rounded-[14px] border border-border bg-card p-6 shadow-xs space-y-4">
              <h3 className="font-heading font-medium text-xl text-foreground">
                Personas
              </h3>

              {personas.length === 0 ? (
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={openPersonaModal}
                    className="gap-1 rounded-[10px] h-8 px-2.5 font-medium text-sm border-border cursor-pointer hover:bg-muted"
                  >
                    <HugeIcon icon={Add01Icon} size={16} />
                    <span>Add persona</span>
                  </Button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {personas.map((persona) => (
                      <div
                        key={persona.id}
                        className="rounded-[10px] border border-border p-2.5 sm:p-3 flex items-center justify-between gap-2.5 bg-card"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="h-8 w-8 rounded-[10px] bg-muted flex items-center justify-center text-sm font-medium text-muted-foreground shrink-0">
                            {persona.name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-foreground truncate">
                              {persona.name}
                              {persona.age ? `, ${persona.age}` : persona.role ? `, ${persona.role.replace(/^Age\s*/i, "")}` : ""}
                            </p>
                            <p className="text-xs text-muted-foreground truncate">
                              {persona.shortDescription || persona.description || "Target persona"}
                            </p>
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDeletePersona(persona.id)}
                          className="text-muted-foreground hover:text-destructive h-7 w-7 shrink-0 cursor-pointer"
                        >
                          <HugeIcon icon={Delete02Icon} size={14} />
                        </Button>
                      </div>
                    ))}
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    onClick={openPersonaModal}
                    className="gap-1 rounded-[10px] h-8 px-2.5 font-medium text-sm border-border cursor-pointer hover:bg-muted"
                  >
                    <HugeIcon icon={Add01Icon} size={16} />
                    <span>Add persona</span>
                  </Button>
                </div>
              )}
            </div>

            {/* Design system & standards Card matching Figma Node 815:10133 / 815:10839 */}
            <div className="rounded-[14px] border border-border bg-card p-6 shadow-xs space-y-4">
              <h3 className="font-heading font-medium text-xl text-foreground">
                Design system & standards
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  id="design-system"
                  label="Design system / guideline"
                  error={errors["design-system"]}
                  className="space-y-2"
                  labelClassName="text-sm font-medium text-foreground"
                >
                  <Select
                    value={designSystem}
                    onValueChange={(value) => {
                      setDesignSystem(value as "SHADCN" | "MUI");
                      clearFieldError("design-system");
                    }}
                  >
                    <SelectTrigger
                      {...fieldControlProps("design-system", errors["design-system"])}
                      className="rounded-[10px] border-border bg-card text-foreground cursor-pointer"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="SHADCN">shadcn</SelectItem>
                      <SelectItem value="MUI">Material UI</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField
                  id="accessibility"
                  label="Accessibility standard"
                  error={errors.accessibility}
                  className="space-y-2"
                  labelClassName="text-sm font-medium text-foreground"
                >
                  <Select
                    value={accessibilityStandard}
                    onValueChange={(value) => {
                      setAccessibilityStandard(value);
                      clearFieldError("accessibility");
                    }}
                  >
                    <SelectTrigger
                      {...fieldControlProps("accessibility", errors.accessibility)}
                      className="rounded-[10px] border-border bg-card text-foreground cursor-pointer"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="WCAG 2.2 AA">WCAG 2.2 AA</SelectItem>
                      <SelectItem value="WCAG 2.2 AAA">WCAG 2.2 AAA</SelectItem>
                      <SelectItem value="WCAG 2.1 AA">WCAG 2.1 AA</SelectItem>
                    </SelectContent>
                  </Select>
                </FormField>
              </div>

              {/* Design system demo preview matching Figma Node 847:17946 */}
              <div className="rounded-[10px] border border-border overflow-hidden bg-muted/20 relative aspect-video max-h-[360px] w-full flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={designSystem === "MUI" ? "/mui_demo.jpg" : "/shadcn_demo.jpg"}
                  alt={designSystem === "MUI" ? "Material UI components preview" : "shadcn components preview"}
                  className="w-full h-full object-cover object-top"
                />
              </div>
            </div>

            {/* Brand & CI Card matching Figma Node 815:10134 / 815:10840 */}
            <div className="rounded-[14px] border border-border bg-card p-6 shadow-xs space-y-4">
              <h3 className="font-heading font-medium text-xl text-foreground">
                Brand & CI
              </h3>

              <div className="space-y-4">
                {/* Brand Colors Swatches */}
                <div className="space-y-3">
                  {brandColors.length > 0 && (
                    <div className="flex flex-wrap gap-3">
                      {brandColors.map((color, idx) => {
                        const field = COLOR_FIELDS[idx];
                        const colorError = field ? errors[field] : undefined;
                        return (
                          <div key={idx} className="flex flex-col gap-1 flex-1 sm:flex-initial">
                            <div
                              className={`rounded-[10px] border p-2 flex items-center justify-between gap-2.5 bg-card shadow-xs min-w-[150px] relative focus-within:ring-2 ${
                                colorError
                                  ? "border-destructive focus-within:ring-destructive/40"
                                  : "border-border focus-within:ring-ring/50"
                              }`}
                            >
                              <label className="flex items-center gap-2.5 flex-1 cursor-pointer">
                                <span
                                  className="h-10 w-10 rounded-[10px] border border-border shrink-0 block relative overflow-hidden shadow-2xs"
                                  style={{ backgroundColor: color }}
                                />
                                <input
                                  id={field}
                                  type="color"
                                  value={color}
                                  aria-invalid={colorError ? true : undefined}
                                  aria-describedby={colorError ? `${field}-error` : undefined}
                                  onChange={(e) => handleColorChange(idx, e.target.value)}
                                  className="sr-only"
                                />
                                <span className="text-sm font-medium text-foreground uppercase font-mono select-none">
                                  {color}
                                </span>
                              </label>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemoveColor(idx);
                                }}
                                className="text-muted-foreground hover:text-destructive p-1 rounded cursor-pointer relative z-10"
                              >
                                <HugeIcon icon={Cancel01Icon} size={14} />
                              </button>
                            </div>
                            {field && <FieldError id={field} error={colorError} />}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* A server error for a color left at its default has no swatch. */}
                  {COLOR_FIELDS.slice(brandColors.length).map(
                    (field) =>
                      errors[field] && (
                        <div key={field} id={field} tabIndex={-1} className="outline-none">
                          <FieldError id={field} error={errors[field]} />
                        </div>
                      )
                  )}

                  <div>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setIsAddColorModalOpen(true)}
                      className="gap-1 rounded-[10px] h-8 px-2.5 font-medium text-sm border-border cursor-pointer hover:bg-muted"
                    >
                      <HugeIcon icon={Add01Icon} size={16} />
                      <span>Add colour</span>
                    </Button>
                  </div>
                </div>

                {/* CI Guideline */}
                <div className="space-y-2 pt-2">
                  <FormField
                    id="ci-guideline"
                    label="CI guideline"
                    error={errors["ci-guideline"]}
                    className="space-y-2"
                    labelClassName="text-sm font-medium text-foreground"
                  >
                    <Textarea
                      {...fieldControlProps("ci-guideline", errors["ci-guideline"])}
                      placeholder="Type your brand rules: logo use, colour ratios, what to avoid."
                      rows={3}
                      value={ciGuideline}
                      onChange={(e) => {
                        setCiGuideline(e.target.value);
                        clearFieldError("ci-guideline");
                      }}
                      className="rounded-[10px] border-border text-sm"
                    />
                  </FormField>

                  {/* Upload row matching Figma Node 815:10158 */}
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setIsUploadCiModalOpen(true)}
                      className="gap-1 rounded-[10px] h-8 px-2.5 font-medium text-sm border-border cursor-pointer hover:bg-muted shrink-0"
                    >
                      <HugeIcon icon={Upload01Icon} size={16} />
                      <span>Upload file</span>
                    </Button>
                    <p className="text-sm text-muted-foreground">
                      .md works best. PDF and Word files are turned into Markdown for AI.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Tone of voice Card matching Figma Node 815:10135 / 815:10841 */}
            <div className="rounded-[14px] border border-border bg-card p-6 shadow-xs space-y-4">
              <h3 className="font-heading font-medium text-xl text-foreground">
                Tone of voice
              </h3>

              <div className="space-y-4">
                {/* Tone Tags row */}
                <div
                  id="tone-of-voice"
                  role="group"
                  tabIndex={-1}
                  aria-label="Tone of voice tags"
                  aria-describedby={errors["tone-of-voice"] ? "tone-of-voice-error" : undefined}
                  className="flex flex-wrap items-center gap-2 rounded-[6px] outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  {toneTags.map((tag) => (
                    <div
                      key={tag}
                      className="rounded-[10px] bg-muted px-2.5 py-1 flex items-center gap-1.5 text-xs font-medium text-foreground"
                    >
                      <span>{tag}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveTag(tag)}
                        className="text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        <HugeIcon icon={Cancel01Icon} size={12} />
                      </button>
                    </div>
                  ))}

                  {isAddingTag ? (
                    <div className="flex items-center gap-1">
                      <Input
                        value={newTagInput}
                        onChange={(e) => setNewTagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddTag(e);
                          }
                        }}
                        placeholder="e.g. Concise"
                        autoFocus
                        className="h-7 w-28 text-xs rounded-[8px]"
                      />
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleAddTag}
                        className="h-7 px-2 text-xs rounded-[8px]"
                      >
                        Add
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setIsAddingTag(false)}
                        className="h-7 px-1.5 text-xs rounded-[8px]"
                      >
                        <HugeIcon icon={Cancel01Icon} size={12} />
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setIsAddingTag(true)}
                      className="h-7 px-2 text-xs font-medium gap-1 rounded-[10px] text-foreground hover:bg-muted cursor-pointer"
                    >
                      <HugeIcon icon={Add01Icon} size={14} />
                      <span>Add</span>
                    </Button>
                  )}
                </div>

                <FieldError id="tone-of-voice" error={errors["tone-of-voice"]} />

                {/* Notes field */}
                <FormField
                  id="tone-notes"
                  label="Notes"
                  error={errors["tone-notes"]}
                  className="space-y-2"
                  labelClassName="text-sm font-medium text-foreground"
                >
                  <Textarea
                    {...fieldControlProps("tone-notes", errors["tone-notes"])}
                    placeholder="Anything AI should know about the tone"
                    rows={2}
                    value={toneNotes}
                    onChange={(e) => {
                      setToneNotes(e.target.value);
                      clearFieldError("tone-notes");
                    }}
                    className="rounded-[10px] border-border text-sm"
                  />
                </FormField>
              </div>
            </div>
          </div>

          {/* Right Column: "What AI knows so far" matching Figma Node 815:10136 / 815:10842 */}
          <div className="w-full lg:w-80 xl:w-96 shrink-0 h-fit lg:sticky lg:top-6 self-start">
            <div className="rounded-[14px] border border-border bg-card p-6 shadow-xs space-y-4">
              <h3 className="font-heading font-medium text-xl text-foreground">
                What AI knows so far
              </h3>

              {/* Checklist items */}
              <div className="space-y-1">
                {/* 1. Project description */}
                <div className="flex items-center gap-2.5 py-2">
                  <HugeIcon icon={Tick02Icon} size={20} className="text-[#497d00] shrink-0" />
                  <span className="text-sm font-medium text-foreground">
                    Project description
                  </span>
                </div>

                {/* 2. Personas */}
                <div className="flex items-center gap-2.5 py-2">
                  {isPersonasCompleted ? (
                    <>
                      <HugeIcon icon={Tick02Icon} size={20} className="text-[#497d00] shrink-0" />
                      <span className="text-sm font-medium text-foreground">
                        {personas.length} {personas.length === 1 ? "persona" : "personas"}
                      </span>
                    </>
                  ) : (
                    <>
                      <HugeIcon icon={MinusSignIcon} size={20} className="text-muted-foreground shrink-0" />
                      <span className="text-sm font-medium text-muted-foreground">
                        Personas
                      </span>
                    </>
                  )}
                </div>

                {/* 3. Design system components */}
                <div className="flex items-center gap-2.5 py-2">
                  {isDesignSystemCompleted ? (
                    <>
                      <HugeIcon icon={Tick02Icon} size={20} className="text-[#497d00] shrink-0" />
                      <span className="text-sm font-medium text-foreground">
                        {designSystem} components
                      </span>
                    </>
                  ) : (
                    <>
                      <HugeIcon icon={MinusSignIcon} size={20} className="text-muted-foreground shrink-0" />
                      <span className="text-sm font-medium text-muted-foreground">
                        Design system components
                      </span>
                    </>
                  )}
                </div>

                {/* 4. Accessibility standard */}
                <div className="flex items-center gap-2.5 py-2">
                  {isAccessibilityCompleted ? (
                    <>
                      <HugeIcon icon={Tick02Icon} size={20} className="text-[#497d00] shrink-0" />
                      <span className="text-sm font-medium text-foreground">
                        {accessibilityStandard}
                      </span>
                    </>
                  ) : (
                    <>
                      <HugeIcon icon={MinusSignIcon} size={20} className="text-muted-foreground shrink-0" />
                      <span className="text-sm font-medium text-muted-foreground">
                        Accessibility standard
                      </span>
                    </>
                  )}
                </div>

                {/* 5. Brand colours */}
                <div className="flex items-center gap-2.5 py-2">
                  {isBrandColoursCompleted ? (
                    <>
                      <HugeIcon icon={Tick02Icon} size={20} className="text-[#497d00] shrink-0" />
                      <span className="text-sm font-medium text-foreground">
                        {brandColors.length} brand colours
                      </span>
                    </>
                  ) : (
                    <>
                      <HugeIcon icon={MinusSignIcon} size={20} className="text-muted-foreground shrink-0" />
                      <span className="text-sm font-medium text-muted-foreground">
                        Brand colours
                      </span>
                    </>
                  )}
                </div>

                {/* 6. CI guideline */}
                <div className="flex items-center gap-2.5 py-2">
                  {isCiGuidelineCompleted ? (
                    <>
                      <HugeIcon icon={Tick02Icon} size={20} className="text-[#497d00] shrink-0" />
                      <span className="text-sm font-medium text-foreground">
                        CI guideline
                      </span>
                    </>
                  ) : (
                    <>
                      <HugeIcon icon={MinusSignIcon} size={20} className="text-muted-foreground shrink-0" />
                      <span className="text-sm font-medium text-muted-foreground">
                        CI guideline
                      </span>
                    </>
                  )}
                </div>

                {/* 7. Tone of voice */}
                <div className="flex items-center gap-2.5 py-2">
                  {isToneOfVoiceCompleted ? (
                    <>
                      <HugeIcon icon={Tick02Icon} size={20} className="text-[#497d00] shrink-0" />
                      <span className="text-sm font-medium text-foreground">
                        Tone of voice
                      </span>
                    </>
                  ) : (
                    <>
                      <HugeIcon icon={MinusSignIcon} size={20} className="text-muted-foreground shrink-0" />
                      <span className="text-sm font-medium text-muted-foreground">
                        Tone of voice
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Missing items warning banner matching Figma Node 815:10893 */}
              {hasMissingItems && (
                <div className="rounded-[10px] bg-[#ffedd5] border border-[#ffedd5] p-2.5 flex items-start gap-2">
                  <HugeIcon icon={Alert02Icon} size={16} className="text-[#c2410c] shrink-0 mt-0.5" />
                  <div className="space-y-0.5 text-xs text-[#c2410c]">
                    <p className="font-medium text-sm">Missing items make A/B less on-brand.</p>
                    <p className="font-normal opacity-90">You can add missing details later.</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Navigation Footer matching Figma Node 815:10137 */}
        <div className="flex items-center justify-between pt-4">
          <Button
            type="button"
            variant="outline"
            asChild
            className="gap-2 rounded-[10px] h-8 px-3 font-medium text-sm border-border cursor-pointer hover:bg-muted"
          >
            <Link href={backHref}>
              <HugeIcon icon={ArrowLeft01Icon} size={16} />
              <span>Back</span>
            </Link>
          </Button>

          <Button
            type="submit"
            disabled={isSubmitting}
            className="gap-2 rounded-[10px] h-8 px-3.5 font-medium text-sm bg-primary text-primary-foreground hover:bg-primary-hover cursor-pointer"
          >
            <span>
              {isSubmitting
                ? "Saving..."
                : isEditMode
                ? "Save design intent"
                : "Next: team & roles"}
            </span>
            <HugeIcon icon={isEditMode ? Tick02Icon : ArrowRight01Icon} size={16} />
          </Button>
        </div>
      </form>

      {/* Modal 12A: Add Persona Dialog matching Figma Node 815:10541 */}
      <Dialog open={isPersonaModalOpen} onOpenChange={setIsPersonaModalOpen}>
        <DialogContent className="sm:max-w-xl rounded-[14px] p-6">
          <form onSubmit={handleCreatePersona} noValidate className="space-y-4">
            <DialogHeader className="flex flex-row items-center justify-between pb-2">
              <DialogTitle className="font-heading font-medium text-xl text-foreground">
                Add persona
              </DialogTitle>
            </DialogHeader>

            <FormAlert message={personaModalError} />

            <div className="space-y-4 max-h-[67vh] overflow-y-auto p-1">
              {/* Name & Age Row */}
              <div className="grid grid-cols-3 gap-3 items-start">
                <FormField
                  id="persona-name"
                  label="Name"
                  required
                  error={personaErrors["persona-name"]}
                  className="col-span-2 space-y-1.5"
                  labelClassName="text-sm font-medium text-foreground"
                >
                  <Input
                    {...fieldControlProps("persona-name", personaErrors["persona-name"])}
                    aria-required
                    placeholder="Mint"
                    value={personaName}
                    onChange={(e) => {
                      setPersonaName(e.target.value);
                      clearPersonaError("persona-name");
                    }}
                    className="rounded-[10px]"
                  />
                </FormField>
                <FormField
                  id="persona-age"
                  label="Age"
                  required
                  error={personaErrors["persona-age"]}
                  className="space-y-1.5"
                  labelClassName="text-sm font-medium text-foreground"
                >
                  <Input
                    {...fieldControlProps("persona-age", personaErrors["persona-age"])}
                    inputMode="numeric"
                    placeholder="20"
                    value={personaAge}
                    onChange={(e) => {
                      setPersonaAge(e.target.value);
                      clearPersonaError("persona-age");
                    }}
                    className="rounded-[10px]"
                  />
                </FormField>
              </div>

              {/* Short description */}
                <FormField
                  id="persona-desc"
                  label="Short description"
                  required
                  error={personaErrors["persona-desc"]}
                  className="space-y-1.5"
                  labelClassName="text-sm font-medium text-foreground"
                >
                  <Input
                    {...fieldControlProps("persona-desc", personaErrors["persona-desc"])}
                    aria-required
                    placeholder="Second-year student, books for her group"
                    value={personaDesc}
                    onChange={(e) => {
                      setPersonaDesc(e.target.value);
                      clearPersonaError("persona-desc");
                    }}
                    className="rounded-[10px]"
                  />
                </FormField>

                <FormField
                  id="persona-behaviors"
                  label="Behavioral considerations"
                  required
                  error={personaErrors["persona-behaviors"]}
                  className="space-y-1.5"
                  labelClassName="text-sm font-medium text-foreground"
                >
                  <Textarea
                    {...fieldControlProps("persona-behaviors", personaErrors["persona-behaviors"])}
                    rows={2}
                    placeholder="Plans group work on her laptop between classes."
                    value={personaBehaviors}
                    onChange={(e) => {
                      setPersonaBehaviors(e.target.value);
                      clearPersonaError("persona-behaviors");
                    }}
                    className="rounded-[10px]"
                  />
                </FormField>

                <FormField
                  id="persona-frustrations"
                  label="Frustrations"
                  required
                  error={personaErrors["persona-frustrations"]}
                  className="space-y-1.5"
                  labelClassName="text-sm font-medium text-foreground"
                >
                  <Textarea
                    {...fieldControlProps("persona-frustrations", personaErrors["persona-frustrations"])}
                    rows={2}
                    placeholder="Opening each room one by one to see when it is free."
                    value={personaFrustrations}
                    onChange={(e) => {
                      setPersonaFrustrations(e.target.value);
                      clearPersonaError("persona-frustrations");
                    }}
                    className="rounded-[10px]"
                  />
                </FormField>

                <FormField
                  id="persona-goals"
                  label="Goals"
                  required
                  error={personaErrors["persona-goals"]}
                  className="space-y-1.5"
                  labelClassName="text-sm font-medium text-foreground"
                >
                  <Textarea
                    {...fieldControlProps("persona-goals", personaErrors["persona-goals"])}
                    rows={2}
                    placeholder="Book a room for her group in one go."
                    value={personaGoals}
                    onChange={(e) => {
                      setPersonaGoals(e.target.value);
                      clearPersonaError("persona-goals");
                    }}
                    className="rounded-[10px]"
                  />
                </FormField>

                <FormField
                  id="persona-tasks"
                  label="Tasks"
                  required
                  error={personaErrors["persona-tasks"]}
                  className="space-y-1.5"
                  labelClassName="text-sm font-medium text-foreground"
                >
                  <Textarea
                    {...fieldControlProps("persona-tasks", personaErrors["persona-tasks"])}
                    rows={2}
                    placeholder="Find a free room and book it for a set time."
                    value={personaTasks}
                    onChange={(e) => {
                      setPersonaTasks(e.target.value);
                      clearPersonaError("persona-tasks");
                    }}
                    className="rounded-[10px]"
                  />
                </FormField>
            </div>

            <DialogFooter className="flex items-center justify-between pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsPersonaModalOpen(false)}
                disabled={isSavingPersona}
                className="rounded-[10px] h-8 px-3 font-medium text-sm border-border cursor-pointer hover:bg-muted"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSavingPersona}
                className="rounded-[10px] h-8 px-3.5 font-medium text-sm bg-primary text-primary-foreground hover:bg-primary-hover cursor-pointer"
              >
                {isSavingPersona ? "Saving..." : "Save persona"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal 12C: Add brand colour dialog matching Figma Node 915:20674 */}
      <Dialog open={isAddColorModalOpen} onOpenChange={setIsAddColorModalOpen}>
        <DialogContent className="sm:max-w-md rounded-[14px] p-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (hexError) {
                document.getElementById("hex-code")?.focus();
                return;
              }
              const color = customHex.toUpperCase();
              if (!brandColors.includes(color)) {
                setBrandColors((prev) => [...prev, color]);
              }
              setIsAddColorModalOpen(false);
            }}
            noValidate
            className="space-y-5"
          >
            <DialogHeader className="flex flex-row items-center justify-between pb-1">
              <DialogTitle className="font-heading font-medium text-xl text-foreground">
                Add brand colour
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-4">
              <ColorPicker value={customHex} onChange={setCustomHex} error={Boolean(hexError)} />

              {/* Hex Row matching Figma Node 915:20839 */}
              <div className="space-y-1.5">
                <div className="flex items-end gap-3">
                  <div
                    className="size-9 rounded-[8px] border border-border shrink-0"
                    style={{
                      backgroundColor: hexError ? "transparent" : customHex,
                    }}
                  />
                  <div className="flex-1 space-y-1.5">
                    <Label htmlFor="hex-code" className="text-sm font-medium text-foreground">
                      Hex code
                    </Label>
                    <Input
                      {...fieldControlProps("hex-code", hexError)}
                      value={customHex}
                      onChange={(e) => {
                        const val = e.target.value.trim().toUpperCase();
                        setCustomHex(val.startsWith("#") ? val : `#${val}`);
                      }}
                      placeholder="#1A73E8"
                      maxLength={7}
                      className="font-mono uppercase text-sm rounded-[10px]"
                    />
                  </div>
                </div>
                <FieldError id="hex-code" error={hexError} />
              </div>
            </div>

            <DialogFooter className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setIsAddColorModalOpen(false)}
                className="rounded-[10px] h-8 px-3 text-sm cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="rounded-[10px] h-8 px-3.5 text-sm font-medium bg-primary text-primary-foreground hover:bg-primary-hover cursor-pointer"
              >
                Add colour
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal 12D: Upload CI guideline dialog matching Figma Node 916:20544 */}
      <Dialog open={isUploadCiModalOpen} onOpenChange={setIsUploadCiModalOpen}>
        <DialogContent className="sm:max-w-lg rounded-[14px] p-6">
          <div className="space-y-5">
            <DialogHeader className="flex flex-row items-center justify-between pb-1">
              <DialogTitle className="font-heading font-medium text-xl text-foreground">
                Upload CI guideline
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-4">
              {/* Dropzone matching Figma Node 916:20686 */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) setPendingCiFile(file);
                }}
                className={`rounded-[12px] border-2 border-dashed p-6 flex flex-col items-center justify-center gap-2 text-center transition-colors ${
                  isDragging ? "border-primary bg-primary/5" : "border-border bg-muted/10 hover:bg-muted/20"
                }`}
              >
                <div className="size-10 rounded-full bg-muted flex items-center justify-center text-muted-foreground mb-1">
                  <HugeIcon icon={Upload01Icon} size={20} />
                </div>
                <p className="text-sm font-medium text-foreground">Drag a file here</p>
                <p className="text-xs text-muted-foreground">.md, PDF or Word</p>
                <input
                  type="file"
                  ref={modalFileInputRef}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) setPendingCiFile(file);
                  }}
                  accept=".md,.pdf,.doc,.docx,.txt"
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => modalFileInputRef.current?.click()}
                  className="rounded-[8px] h-7 px-2.5 text-xs mt-2 border-border cursor-pointer"
                >
                  Browse files
                </Button>
              </div>

              {/* Uploaded file preview matching Figma Node 916:20708 */}
              {pendingCiFile && (
                <div className="rounded-[10px] border border-border p-3 flex items-center justify-between gap-3 bg-card shadow-2xs">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="size-9 rounded-[8px] bg-muted flex items-center justify-center text-muted-foreground shrink-0">
                      <HugeIcon icon={File01Icon} size={18} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">
                        {pendingCiFile.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {(pendingCiFile.size / (1024 * 1024)).toFixed(1)} MB
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setPendingCiFile(null)}
                    className="text-muted-foreground hover:text-destructive h-7 w-7 shrink-0 cursor-pointer"
                  >
                    <HugeIcon icon={Cancel01Icon} size={14} />
                  </Button>
                </div>
              )}

              {/* Upload note matching Figma Node 916:20734 */}
              <p className="text-xs text-muted-foreground leading-relaxed">
                PDF and Word files are turned into Markdown so AI can read them. .md works best.
              </p>
            </div>

            <DialogFooter className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setPendingCiFile(null);
                  setIsUploadCiModalOpen(false);
                }}
                className="rounded-[10px] h-8 px-3 text-sm cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={!pendingCiFile}
                onClick={() => {
                  if (!pendingCiFile) return;
                  const reader = new FileReader();
                  reader.onload = (event) => {
                    const content = event.target?.result as string;
                    if (content) {
                      setCiGuideline((prev) =>
                        prev
                          ? `${prev}\n\n# ${pendingCiFile.name}\n${content}`
                          : `# ${pendingCiFile.name}\n${content}`
                      );
                    } else {
                      setCiGuideline((prev) =>
                        prev
                          ? `${prev}\n\n[Uploaded CI: ${pendingCiFile.name}]`
                          : `[Uploaded CI: ${pendingCiFile.name}]`
                      );
                    }
                  };
                  reader.readAsText(pendingCiFile);
                  clearFieldError("ci-guideline");
                  setPendingCiFile(null);
                  setIsUploadCiModalOpen(false);
                }}
                className="rounded-[10px] h-8 px-3.5 text-sm font-medium bg-primary text-primary-foreground hover:bg-primary-hover cursor-pointer"
              >
                Upload
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
