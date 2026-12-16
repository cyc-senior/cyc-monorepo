"use client";

import * as React from "react";
import { FormField, fieldControlProps } from "@/components/ui/form-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { previewSrcDoc } from "@/lib/design-system-client";
import type { UiLibrary } from "@/lib/project-client";

/** Width the preview document is laid out at before it is scaled to fit. */
const FRAME_WIDTH = 1200;
const FRAME_HEIGHT = 780;

/** The preview document, drawn at desktop width and scaled into the card. */
function MiniPreview({ html, failed }: { html: string | null; failed: boolean }) {
  const ref = React.useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = React.useState(0);
  React.useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const scale = width / FRAME_WIDTH;

  return (
    <div
      ref={ref}
      className="relative w-full overflow-hidden rounded-[10px] border border-border bg-muted/20"
      style={{ aspectRatio: `${FRAME_WIDTH} / ${FRAME_HEIGHT}` }}
    >
      {html && scale > 0 ? (
        <iframe
          title="Live preview of the design system"
          sandbox=""
          srcDoc={previewSrcDoc(html)}
          className="absolute left-0 top-0 origin-top-left border-0 bg-white"
          style={{
            width: FRAME_WIDTH,
            height: FRAME_HEIGHT,
            transform: `scale(${scale})`,
          }}
        />
      ) : failed ? (
        <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-muted-foreground">
          The preview couldn&apos;t load. You can still save the design intent.
        </p>
      ) : (
        <Skeleton className="absolute inset-0" />
      )}
    </div>
  );
}

export interface DesignSystemSectionProps {
  designSystem: UiLibrary;
  accessibilityStandard: string;
  errors: { designSystem?: string; accessibility?: string };
  onDesignSystemChange: (value: UiLibrary) => void;
  onAccessibilityChange: (value: string) => void;
  previewHtml: string | null;
  previewFailed: boolean;
}

/** Design system and accessibility standard, over a live preview. */
export function DesignSystemSection({
  designSystem,
  accessibilityStandard,
  errors,
  onDesignSystemChange,
  onAccessibilityChange,
  previewHtml,
  previewFailed,
}: DesignSystemSectionProps) {
  return (
    <div className="space-y-4 rounded-[14px] border border-border bg-card p-6 shadow-xs">
      <h3 className="font-heading text-xl font-medium text-foreground">
        Design system & standards
      </h3>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField
          id="design-system"
          label="Design system / guideline"
          error={errors.designSystem}
          className="space-y-2"
          labelClassName="text-sm font-medium text-foreground"
        >
          <Select
            value={designSystem}
            onValueChange={(value) => onDesignSystemChange(value as UiLibrary)}
          >
            <SelectTrigger
              {...fieldControlProps("design-system", errors.designSystem)}
              className="cursor-pointer rounded-[10px] border-border bg-card text-foreground"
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
          <Select value={accessibilityStandard} onValueChange={onAccessibilityChange}>
            <SelectTrigger
              {...fieldControlProps("accessibility", errors.accessibility)}
              className="cursor-pointer rounded-[10px] border-border bg-card text-foreground"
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

      <div className="space-y-2">
        <MiniPreview html={previewHtml} failed={previewFailed} />
        <p className="text-xs text-muted-foreground">
          Updates as you change the colours, fonts and icon set.
        </p>
      </div>
    </div>
  );
}
