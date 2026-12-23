"use client";

import * as React from "react";
import { Add01Icon, Cancel01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import {
  FieldError,
  FormAlert,
  FormField,
  fieldControlProps,
} from "@/components/ui/form-field";
import { HugeIcon } from "@/components/ui/huge-icon";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  checkSteps,
  MAX_SCENARIO_NAME,
  MAX_STEPS,
  MAX_STEP_TEXT,
  scenarioToGherkin,
  STEP_KEYWORDS,
  type ScenarioStep,
  type StepKeyword,
} from "@/lib/scenario-steps";
import { serverFieldErrors } from "@/lib/server-field-errors";
import { useFieldErrors, type FieldErrors } from "@/lib/use-field-errors";

/** A step being edited, with a stable key so inserting a row keeps focus right. */
type Row = ScenarioStep & { key: string };

type Field = "scenario-name" | "scenario-steps" | `scenario-step-${number}-text`;

const FIELD_ORDER: Field[] = [
  ...Array.from({ length: MAX_STEPS }, (_, i): Field => `scenario-step-${i}-text`),
  "scenario-steps",
  "scenario-name",
];

const PLACEHOLDERS: Record<StepKeyword, string> = {
  GIVEN: "room 2 is free at 14:00",
  WHEN: "I book room 2 for 14:00",
  THEN: "I see a booking confirmation",
  AND: "the room shows as taken",
};

const newRow = (keyword: StepKeyword): Row => ({
  key: crypto.randomUUID(),
  keyword,
  text: "",
});

export interface ScenarioBuilderProps {
  /** The scenario being edited; none for a new one. */
  initial?: { name: string; steps: ScenarioStep[] };
  submitLabel: string;
  /** Saves the scenario. A rejected promise shows as the form's error. */
  onSave: (scenario: { name: string; steps: ScenarioStep[] }) => Promise<void>;
  onCancel?: () => void;
}

/** Writes one Gherkin scenario, a row per step, with the result shown live. */
export function ScenarioBuilder({ initial, submitLabel, onSave, onCancel }: ScenarioBuilderProps) {
  const [name, setName] = React.useState(initial?.name ?? "");
  const [rows, setRows] = React.useState<Row[]>(() =>
    initial && initial.steps.length > 0
      ? initial.steps.map((step) => ({ ...step, key: crypto.randomUUID() }))
      : [newRow("GIVEN"), newRow("WHEN"), newRow("THEN")]
  );
  const [isSaving, setIsSaving] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const { errors, setErrors, clearFieldError, focusFirstError } = useFieldErrors<Field>();

  /** The row whose text field takes focus after the next render. */
  const focusKey = React.useRef<string | null>(null);
  const inputs = React.useRef(new Map<string, HTMLInputElement>());
  React.useEffect(() => {
    if (!focusKey.current) return;
    inputs.current.get(focusKey.current)?.focus();
    focusKey.current = null;
  }, [rows]);

  /** Row errors are keyed by position, so they go when rows move. */
  const clearStepErrors = () =>
    setErrors((prev) => (prev["scenario-name"] ? { "scenario-name": prev["scenario-name"] } : {}));

  const update = (index: number, patch: Partial<ScenarioStep>) => {
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
    clearFieldError(`scenario-step-${index}-text`);
    clearFieldError("scenario-steps");
  };

  const insertBelow = (index: number) => {
    if (rows.length >= MAX_STEPS) return;
    const row = newRow("AND");
    focusKey.current = row.key;
    clearStepErrors();
    setRows((prev) => [...prev.slice(0, index + 1), row, ...prev.slice(index + 1)]);
  };

  const remove = (index: number) => {
    if (rows.length <= 1) return;
    focusKey.current = rows[index === 0 ? 1 : index - 1].key;
    clearStepErrors();
    setRows((prev) => prev.filter((_, i) => i !== index));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    const steps = rows.map(({ keyword, text }) => ({ keyword, text: text.trim() }));
    const problems = checkSteps(steps);
    const invalid: FieldErrors<Field> = {};
    for (const [index, message] of Object.entries(problems.rows)) {
      invalid[`scenario-step-${Number(index)}-text`] = message;
    }
    if (problems.sequence) invalid["scenario-steps"] = problems.sequence;
    if (!name.trim()) invalid["scenario-name"] = "Give the scenario a name.";
    setErrors(invalid);
    setFormError(null);
    if (Object.keys(invalid).length > 0) {
      focusFirstError(FIELD_ORDER);
      return;
    }

    setIsSaving(true);
    try {
      await onSave({ name: name.trim(), steps });
      if (!initial) {
        setName("");
        setRows([newRow("GIVEN"), newRow("WHEN"), newRow("THEN")]);
      }
    } catch (error: unknown) {
      const server = serverFieldErrors<Field>(
        error,
        { name: "scenario-name", steps: "scenario-steps" },
        { fallback: "Couldn't save the scenario." }
      );
      setErrors(server.fieldErrors);
      setFormError(server.formError);
      focusFirstError(FIELD_ORDER);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FormAlert message={formError} />

      <div
        id="scenario-steps"
        role="group"
        tabIndex={-1}
        aria-label="Steps"
        aria-describedby={errors["scenario-steps"] ? "scenario-steps-error" : undefined}
        className="space-y-2 rounded-[10px] outline-none"
      >
        {rows.map((row, index) => {
          const fieldId = `scenario-step-${index}-text` as const;
          return (
            <div key={row.key} className="space-y-1">
              <div className="flex items-center gap-2">
                <Select
                  value={row.keyword}
                  onValueChange={(value) => update(index, { keyword: value as StepKeyword })}
                >
                  <SelectTrigger
                    aria-label={`Step ${index + 1} keyword`}
                    className="w-[104px] shrink-0 cursor-pointer rounded-[10px] border-border bg-card text-sm font-medium"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STEP_KEYWORDS.map((option) => (
                      <SelectItem
                        key={option.value}
                        value={option.value}
                        disabled={index === 0 && option.value === "AND"}
                      >
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  {...fieldControlProps(fieldId, errors[fieldId])}
                  ref={(element: HTMLInputElement | null) => {
                    if (element) inputs.current.set(row.key, element);
                    else inputs.current.delete(row.key);
                  }}
                  aria-label={`Step ${index + 1} text`}
                  placeholder={PLACEHOLDERS[row.keyword]}
                  value={row.text}
                  maxLength={MAX_STEP_TEXT}
                  onChange={(e) => update(index, { text: e.target.value })}
                  onKeyDown={(e) => {
                    // An IME's own Enter confirms the composition.
                    if (e.nativeEvent.isComposing) return;
                    if (e.key === "Enter") {
                      e.preventDefault();
                      insertBelow(index);
                    } else if (e.key === "Backspace" && row.text === "" && !e.repeat && rows.length > 1) {
                      e.preventDefault();
                      remove(index);
                    }
                  }}
                  className="min-w-0 flex-1 rounded-[10px] text-sm"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label={`Add a step below step ${index + 1}`}
                  disabled={rows.length >= MAX_STEPS}
                  onClick={() => insertBelow(index)}
                  className="size-9 shrink-0 cursor-pointer rounded-[10px] border-border"
                >
                  <HugeIcon icon={Add01Icon} size={16} />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label={`Remove step ${index + 1}`}
                  disabled={rows.length <= 1}
                  onClick={() => remove(index)}
                  className="size-9 shrink-0 cursor-pointer rounded-[10px] border-border"
                >
                  <HugeIcon icon={Cancel01Icon} size={16} />
                </Button>
              </div>
              <FieldError id={fieldId} error={errors[fieldId]} className="pl-[112px]" />
            </div>
          );
        })}
      </div>
      <FieldError id="scenario-steps" error={errors["scenario-steps"]} />
      <p className="text-xs text-muted-foreground">
        Given sets the scene, When is what the user does, Then is what they should see. Press Enter
        for another step.
      </p>

      <div className="space-y-1.5">
        <span className="text-xs font-medium text-muted-foreground">Preview</span>
        <pre
          aria-label="Gherkin preview"
          className="overflow-x-auto whitespace-pre-wrap rounded-[10px] border border-border bg-muted/30 p-3 font-mono text-xs leading-5 text-foreground"
        >
          {scenarioToGherkin(name, rows)}
        </pre>
      </div>

      <FormField
        id="scenario-name"
        label="Scenario name"
        required
        error={errors["scenario-name"]}
        className="space-y-2"
        labelClassName="text-sm font-medium text-foreground"
      >
        <Input
          {...fieldControlProps("scenario-name", errors["scenario-name"])}
          aria-required
          placeholder="Booking a free room"
          value={name}
          maxLength={MAX_SCENARIO_NAME}
          onChange={(e) => {
            setName(e.target.value);
            clearFieldError("scenario-name");
          }}
          className="rounded-[10px]"
        />
      </FormField>

      <div className="flex items-center justify-end gap-2">
        {onCancel && (
          <Button
            type="button"
            variant="ghost"
            disabled={isSaving}
            onClick={onCancel}
            className="h-8 cursor-pointer rounded-[10px] px-3 text-sm"
          >
            Cancel
          </Button>
        )}
        <Button
          type="submit"
          disabled={isSaving}
          className="h-8 cursor-pointer rounded-[10px] bg-primary px-3.5 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
        >
          {isSaving ? "Saving..." : submitLabel}
        </Button>
      </div>
    </form>
  );
}
