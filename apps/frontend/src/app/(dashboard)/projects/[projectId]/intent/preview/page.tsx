"use client";

import { useParams } from "next/navigation";
import { DesignSystemPreview } from "@/components/projects/DesignSystemPreview";

/** The saved design system, outside the setup wizard. */
export default function DesignSystemPage() {
  const params = useParams();
  const projectId = params.projectId as string;

  return (
    <div className="p-6 sm:p-10 space-y-8">
      <div className="space-y-1">
        <h1 className="text-3xl font-heading font-medium tracking-tight text-foreground">
          Design system
        </h1>
        <p className="text-sm text-muted-foreground">
          What AI builds every design with: your colours, fonts and icons on the components you picked.
        </p>
      </div>
      <DesignSystemPreview
        projectId={projectId}
        editHref={`/projects/${projectId}/intent`}
        doneLabel="Back to project"
      />
    </div>
  );
}
