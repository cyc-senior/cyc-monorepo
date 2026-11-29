"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldError, fieldControlProps } from "@/components/ui/form-field";
import { HugeIcon } from "@/components/ui/huge-icon";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import type { FieldErrors } from "@/lib/use-field-errors";
import { serverFieldErrors } from "@/lib/server-field-errors";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface InviteRow {
  /** The input's id and its error key. Stays put when other rows are removed. */
  id: string;
  email: string;
}

/** The email rows of an invite form, starting with one empty row. */
export function useInviteRows(idPrefix: string) {
  const [rows, setRows] = React.useState<InviteRow[]>(() => [
    { id: `${idPrefix}-0`, email: "" },
  ]);
  const nextRow = React.useRef(1);
  const newRow = () => ({ id: `${idPrefix}-${nextRow.current++}`, email: "" });

  return {
    rows,
    setRows,
    setEmail: (id: string, email: string) =>
      setRows((prev) => prev.map((row) => (row.id === id ? { ...row, email } : row))),
    addRow: () => {
      const row = newRow();
      setRows((prev) => [...prev, row]);
    },
    removeRow: (id: string) =>
      setRows((prev) => prev.filter((row) => row.id !== id)),
    resetRows: () => setRows([newRow()]),
  };
}

/** Errors for the filled rows that don't look like an email address. */
export function inviteRowErrors(rows: InviteRow[]): FieldErrors<string> {
  const errors: FieldErrors<string> = {};
  for (const row of rows) {
    const email = row.email.trim();
    if (email && !EMAIL_REGEX.test(email)) {
      errors[row.id] = "Enter a valid email address.";
    }
  }
  return errors;
}

/** Why one invitation failed, to show under its email. */
export function inviteFailureMessage(reason: unknown): string {
  const server = serverFieldErrors<string>(
    reason,
    { email: "email" },
    { fallback: "Couldn't send this invitation." }
  );
  return (
    server.fieldErrors.email ?? server.formError ?? "Couldn't send this invitation."
  );
}

export function InviteEmailRows({
  rows,
  errors,
  onChange,
  onRemove,
  inputClassName,
  removeClassName,
}: {
  rows: InviteRow[];
  errors: FieldErrors<string>;
  onChange: (id: string, email: string) => void;
  onRemove: (id: string) => void;
  inputClassName?: string;
  removeClassName?: string;
}) {
  return (
    <div className="space-y-2">
      {rows.map((row, index) => (
        <div key={row.id} className="space-y-1">
          <div className="flex items-center gap-2">
            <Input
              {...fieldControlProps(row.id, errors[row.id])}
              type="email"
              aria-label={`Teammate email ${index + 1}`}
              placeholder="e.g. teammate@company.com"
              value={row.email}
              onChange={(e) => onChange(row.id, e.target.value)}
              className={inputClassName}
            />
            {rows.length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Remove email ${index + 1}`}
                onClick={() => onRemove(row.id)}
                className={removeClassName}
              >
                <HugeIcon icon={Cancel01Icon} size={16} />
              </Button>
            )}
          </div>
          <FieldError id={row.id} error={errors[row.id]} />
        </div>
      ))}
    </div>
  );
}
