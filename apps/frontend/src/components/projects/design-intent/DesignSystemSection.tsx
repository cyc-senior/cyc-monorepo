"use client";

import { FormField, fieldControlProps } from "@/components/ui/form-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { UiLibrary } from "@/lib/project-client";

export interface DesignSystemSectionProps {
  designSystem: UiLibrary;
  accessibilityStandard: string;
  errors: { designSystem?: string; accessibility?: string };
  onDesignSystemChange: (value: UiLibrary) => void;
  onAccessibilityChange: (value: string) => void;
}

/** The component library designs are built from, and the standard they meet. */
export function DesignSystemSection({
  designSystem,
  accessibilityStandard,
  errors,
  onDesignSystemChange,
  onAccessibilityChange,
}: DesignSystemSectionProps) {
  return (
    <div className="grid grid-cols-1 gap-3 @md:grid-cols-2">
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
            className="w-full cursor-pointer rounded-[10px] border-border bg-card text-foreground"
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
            className="w-full cursor-pointer rounded-[10px] border-border bg-card text-foreground"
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
  );
}
