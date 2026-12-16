"use client";

import { useParams } from "next/navigation";
import { StepProgress } from "@/components/wizard/StepProgress";
import { DesignSystemPreview } from "@/components/projects/DesignSystemPreview";

/** Step 3 of the new-project wizard: see the design system the intent makes. */
export default function DesignSystemSetupPage() {
  const params = useParams();
  const projectId = params.projectId as string;

  return (
    <div className="p-6 sm:p-10 space-y-8">
      <StepProgress
        currentStep={3}
        stepLabel="STEP 3 OF 3"
        stepName="DESIGN SYSTEM"
        title="Your design system"
        description="This is what AI builds every design with: your colours, fonts and icons on the components you picked. Go back to change anything."
      />
      <DesignSystemPreview
        projectId={projectId}
        editHref={`/projects/${projectId}/setup/intent`}
        doneLabel="Finish setup"
      />
    </div>
  );
}
