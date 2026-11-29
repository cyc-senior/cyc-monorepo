import axios from "axios";
import type { FieldErrors } from "@/lib/use-field-errors";

/**
 * The properties a form can show errors for: their names, or a map from name to
 * the key the form uses (its control id) when the two differ.
 */
export type ServerFields<K extends string> =
  | readonly K[]
  | Readonly<Record<string, K>>;

export interface ServerFieldErrorsOptions {
  /** What failed, as a sentence: "Couldn't save the story." */
  fallback?: string;
  /** Property → name to use in messages when the property name reads badly. */
  labels?: Record<string, string>;
}

export interface ServerFieldErrors<K extends string> {
  /** Keyed as `fields` says. */
  fieldErrors: FieldErrors<K>;
  /** For the alert above the form; null when every message found a field. */
  formError: string | null;
}

/** `primaryColor` → "Primary color". */
function humanize(property: string): string {
  const words = property
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * Rewrites a class-validator message (without its leading property name).
 * Lower `rank` wins when one field has several messages: a missing value fails
 * every rule at once, and "is required" is the one worth showing.
 */
function friendly(label: string, rule: string): { rank: number; text: string } {
  if (rule === "should not be empty") {
    return { rank: 0, text: `${label} is required.` };
  }
  if (/^must be an? email$/.test(rule)) {
    return { rank: 1, text: "Enter a valid email address." };
  }
  let match = rule.match(/^must be shorter than or equal to (\d+) characters$/);
  if (match) {
    return { rank: 1, text: `${label} must be ${match[1]} characters or fewer.` };
  }
  match = rule.match(/^must be longer than or equal to (\d+) characters$/);
  if (match) {
    return { rank: 1, text: `${label} must be at least ${match[1]} characters.` };
  }
  match = rule.match(/^must contain no more than (\d+) elements$/);
  if (match) {
    return { rank: 1, text: `${label} can have at most ${match[1]} items.` };
  }
  if (rule === "must be an integer number") {
    return { rank: 1, text: `${label} must be a whole number.` };
  }
  if (rule === "must be a string") {
    return { rank: 2, text: `${label} must be text.` };
  }
  return { rank: 1, text: `${label} ${rule}.` };
}

/**
 * Splits a failed request into per-field messages and a form-level one. A 400
 * from the API's ValidationPipe is `{ message: string[] }`, each message
 * starting with the property name (`each value in <name> ...` for lists).
 */
export function serverFieldErrors<K extends string>(
  err: unknown,
  fields: ServerFields<K>,
  { fallback = "Couldn't save.", labels = {} }: ServerFieldErrorsOptions = {}
): ServerFieldErrors<K> {
  const keys = new Map<string, K>(
    Array.isArray(fields)
      ? (fields as readonly K[]).map((field) => [field, field])
      : Object.entries(fields as Record<string, K>)
  );
  const generic = `${fallback} Try again.`;
  const none: FieldErrors<K> = {};

  if (!axios.isAxiosError<{ message?: string | string[] }>(err)) {
    return { fieldErrors: none, formError: generic };
  }
  if (!err.response) {
    return {
      fieldErrors: none,
      formError: `${fallback} Check your connection and try again.`,
    };
  }

  const { status, data } = err.response;
  const message = data?.message;

  if (status === 400 && Array.isArray(message)) {
    const found = new Map<K, { rank: number; text: string }>();
    const unmatched: string[] = [];

    for (const entry of message) {
      const each = entry.match(/^each value in (\S+) (.*)$/);
      const [first, ...rest] = entry.split(" ");
      const property = each ? each[1] : first;
      const field = keys.get(property);
      if (!field) {
        unmatched.push(entry);
        continue;
      }
      const label = labels[property] ?? humanize(property);
      const next = each
        ? friendly(`Each entry in ${label.toLowerCase()}`, each[2])
        : friendly(label, rest.join(" "));
      const current = found.get(field);
      if (!current || next.rank < current.rank) found.set(field, next);
    }

    const fieldErrors: FieldErrors<K> = {};
    found.forEach((value, key) => {
      fieldErrors[key] = value.text;
    });
    return {
      fieldErrors,
      formError: unmatched.length
        ? `${fallback} ${unmatched.join(". ")}.`
        : found.size === 0
          ? generic
          : null,
    };
  }

  // A reason the API wrote for people (permission, conflict, not found).
  if (status < 500 && typeof message === "string" && message) {
    return { fieldErrors: none, formError: message };
  }
  return { fieldErrors: none, formError: generic };
}
