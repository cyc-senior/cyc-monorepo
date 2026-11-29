"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { HugeIcon } from "@/components/ui/huge-icon";
import { Alert02Icon } from "@hugeicons/core-free-icons";

/**
 * Props that tie a control to its `<FormField>`. Spread them onto the `Input`,
 * `Textarea` or `SelectTrigger`: `<Input {...fieldControlProps("name", error)} />`.
 * Pass `hint: true` when the field has a hint.
 */
export function fieldControlProps(
  id: string,
  error: string | null | undefined,
  { hint = false }: { hint?: boolean } = {}
) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`]
    .filter(Boolean)
    .join(" ");
  return {
    id,
    error: Boolean(error),
    "aria-describedby": describedBy || undefined,
  };
}

/** The message under a control (or group) whose id is `id`. */
export function FieldError({
  id,
  error,
  className,
}: {
  id: string;
  error?: string | null;
  className?: string;
}) {
  if (!error) return null;
  return (
    <p id={`${id}-error`} className={cn("text-xs text-destructive", className)}>
      {error}
    </p>
  );
}

export interface FormFieldProps {
  /** The control's id, and its key in `useFieldErrors`. */
  id: string;
  label: React.ReactNode;
  required?: boolean;
  error?: string | null;
  hint?: React.ReactNode;
  className?: string;
  labelClassName?: string;
  /** Sits at the end of the label's row, e.g. a "Forgot password?" link. */
  labelAction?: React.ReactNode;
  /** The control. Give it `{...fieldControlProps(id, error)}`. */
  children: React.ReactNode;
}

/** Label, control, optional hint and the field's own error message. */
export function FormField({
  id,
  label,
  required,
  error,
  hint,
  className,
  labelClassName,
  labelAction,
  children,
}: FormFieldProps) {
  const labelElement = (
    <Label htmlFor={id} className={labelClassName}>
      {label} {required && <span className="text-destructive">*</span>}
    </Label>
  );

  return (
    <div className={cn("space-y-1.5", className)}>
      {labelAction ? (
        <div className="flex items-center justify-between">
          {labelElement}
          {labelAction}
        </div>
      ) : (
        labelElement
      )}
      {children}
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      <FieldError id={id} error={error} />
    </div>
  );
}

/**
 * The alert above a form, for failures that belong to no field (network,
 * permission, unknown server errors). Scrolls into view when it appears, so it
 * is seen from a Submit button further down.
 */
export function FormAlert({
  message,
  className,
}: {
  message?: string | null;
  className?: string;
}) {
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (message) {
      ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [message]);

  if (!message) return null;
  return (
    <Alert ref={ref} variant="destructive" className={className}>
      <HugeIcon icon={Alert02Icon} size={16} />
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}
