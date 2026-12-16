"use client";

import { useParams, useRouter } from "next/navigation";
import { DesignIntentForm } from "@/components/projects/DesignIntentForm";

/** Step 2 of the new-project wizard, and its last. Editing later happens at /intent. */
export default function DesignIntentSetupPage() {
  const params = useParams();
  const router = useRouter();
  const projectId = params.projectId as string;

  return (
    <DesignIntentForm
      projectId={projectId}
      mode="setup"
      backHref={`/projects/${projectId}`}
      onSaved={() => router.push(`/projects/${projectId}`)}
    />
  );
}
