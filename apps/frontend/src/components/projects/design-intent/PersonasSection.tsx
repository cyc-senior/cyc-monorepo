"use client";

import * as React from "react";
import { Add01Icon, Delete02Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormAlert, FormField, fieldControlProps } from "@/components/ui/form-field";
import { HugeIcon } from "@/components/ui/huge-icon";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createPersona, deletePersona, type PersonaItem } from "@/lib/project-client";
import { serverFieldErrors } from "@/lib/server-field-errors";
import { useFieldErrors, type FieldErrors } from "@/lib/use-field-errors";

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

export interface PersonasSectionProps {
  projectId: string;
  personas: PersonaItem[];
  onChange: (personas: PersonaItem[]) => void;
}

/**
 * The project's personas, added and removed right away (not with the form's
 * save). Rendered outside the intent <form>: the dialog has a form of its own.
 */
export function PersonasSection({ projectId, personas, onChange }: PersonasSectionProps) {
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

      onChange([...personas, created]);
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
      onChange(personas.filter((p) => p.id !== personaId));
    } catch {
      // Ignored
    }
  };

  return (
    <>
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

    </>
  );
}
