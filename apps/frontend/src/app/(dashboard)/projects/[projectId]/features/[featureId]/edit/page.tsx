"use client";

import { useParams } from "next/navigation";
import { FeatureForm } from "@/components/projects/FeatureForm";

/** Edit a feature and its scope. */
export default function EditFeaturePage() {
  const params = useParams();
  return (
    <FeatureForm
      key={params.featureId as string}
      projectId={params.projectId as string}
      featureId={params.featureId as string}
    />
  );
}
