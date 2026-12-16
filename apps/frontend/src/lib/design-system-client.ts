import { apiFetch, apiFetchWithCache, CACHE_MINUTES } from "./api-client";
import type { DesignIntentPayload, IconSetId, UiLibrary } from "./project-client";

/** One colour as designs will use it, with how readable text on it is. */
export interface ColorToken {
  /** A role (`primary`, `error`, ...) or `extra` for another brand colour. */
  role: string;
  label: string;
  hex: string;
  /** The text colour used on top of it. */
  foreground: string;
  /** WCAG contrast ratio of `foreground` on `hex`. */
  contrast: number;
  aa: boolean;
  aaa: boolean;
  /** The role was left empty: this is the design system's own colour. */
  isDefault: boolean;
}

export interface DesignSystemPreviewResult {
  /** A script-free HTML document, for a sandboxed iframe. */
  html: string;
  tokens: ColorToken[];
}

export interface FontFamilyInfo {
  family: string;
  category: "sans" | "serif" | "display" | "handwriting" | "mono";
  weights: number[];
  subsets: string[];
}

export interface IconSetInfo {
  id: IconSetId;
  label: string;
  samples: Array<{ name: string; svg: string }>;
}

/** The icon set that goes with a design system when none is chosen. */
export function defaultIconSet(system: UiLibrary): IconSetId {
  return system === "MUI" ? "MATERIAL_SYMBOLS" : "LUCIDE";
}

export function listFonts(): Promise<FontFamilyInfo[]> {
  return apiFetchWithCache<FontFamilyInfo[]>("/design-system/fonts", {
    cacheMinutes: CACHE_MINUTES.stable,
  });
}

export function listIconSets(): Promise<IconSetInfo[]> {
  return apiFetchWithCache<IconSetInfo[]>("/design-system/icon-sets", {
    cacheMinutes: CACHE_MINUTES.stable,
  });
}

/** The preview of the project's saved design intent. */
export function getDesignSystemPreview(
  projectId: string
): Promise<DesignSystemPreviewResult> {
  return apiFetch<DesignSystemPreviewResult>(
    `/projects/${projectId}/design-intent/preview`
  );
}

/** The preview of a design intent that is still being edited. Saves nothing. */
export function previewDesignIntent(
  projectId: string,
  draft: Partial<DesignIntentPayload>,
  signal?: AbortSignal
): Promise<DesignSystemPreviewResult> {
  return apiFetch<DesignSystemPreviewResult>(
    `/projects/${projectId}/design-intent/preview`,
    { method: "POST", body: draft, signal, readOnly: true }
  );
}

/**
 * The preview document with a policy that blocks everything but inline styles
 * and Google Fonts. Render it with `sandbox=""`: it needs no scripts.
 */
export function previewSrcDoc(html: string): string {
  const csp = [
    "default-src 'none'",
    "style-src 'unsafe-inline' https://fonts.googleapis.com",
    "font-src https://fonts.gstatic.com data:",
    "img-src data:",
  ].join("; ");
  return html.replace(
    /<head>/i,
    `<head><meta http-equiv="Content-Security-Policy" content="${csp}">`
  );
}
