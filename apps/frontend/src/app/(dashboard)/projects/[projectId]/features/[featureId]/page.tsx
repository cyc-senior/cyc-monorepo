"use client";

import { useParams } from "next/navigation";
import { FeatureDetail } from "@/components/projects/features/FeatureDetail";

/** A feature and its Gherkin scenarios. */
export default function FeaturePage() {
  const params = useParams();
  return (
    <FeatureDetail
      key={params.featureId as string}
      projectId={params.projectId as string}
      featureId={params.featureId as string}
    />
  );
}
