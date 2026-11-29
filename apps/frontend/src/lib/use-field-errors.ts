"use client";

import * as React from "react";

export type FieldErrors<K extends string> = Partial<Record<K, string>>;

/**
 * Per-field form errors. Each key must equal the `id` of its control, so
 * `focusFirstError` can find it. A group (checkboxes, swatches) used as a key
 * needs `tabIndex={-1}` to take focus.
 */
export function useFieldErrors<K extends string>() {
  const [errors, setErrors] = React.useState<FieldErrors<K>>({});
  // Focusing waits for the render that shows the errors (and, for some forms,
  // the controls themselves), so it runs in an effect.
  const pendingOrder = React.useRef<K[] | null>(null);
  const [focusRequest, setFocusRequest] = React.useState(0);

  const setFieldError = React.useCallback((key: K, message: string) => {
    setErrors((prev) => ({ ...prev, [key]: message }));
  }, []);

  const clearFieldError = React.useCallback((key: K) => {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const hasErrors = Object.values(errors).some(Boolean);

  /** Scrolls to and focuses the first field of `order` that has an error. */
  const focusFirstError = React.useCallback((order: K[]) => {
    pendingOrder.current = order;
    setFocusRequest((n) => n + 1);
  }, []);

  React.useEffect(() => {
    const order = pendingOrder.current;
    if (!order) return;
    pendingOrder.current = null;
    const key = order.find((k) => errors[k]);
    if (!key) return;
    const element = document.getElementById(key);
    element?.scrollIntoView({ block: "center", behavior: "smooth" });
    element?.focus({ preventScroll: true });
  }, [focusRequest, errors]);

  return {
    errors,
    setErrors,
    setFieldError,
    clearFieldError,
    hasErrors,
    focusFirstError,
  };
}
