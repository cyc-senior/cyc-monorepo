"use client";

import { useParams, useRouter } from "next/navigation";
import { DesignIntentForm } from "@/components/projects/DesignIntentForm";

/** Edit the project's design intent (no wizard progress). */
export default function DesignIntentPage() {
  const params = useParams();
  const router = useRouter();
  const projectId = params.projectId as string;

  return (
    <DesignIntentForm
      projectId={projectId}
      mode="edit"
      backHref={`/projects/${projectId}`}
      onSaved={() => router.push(`/projects/${projectId}`)}
    />
  );
}
