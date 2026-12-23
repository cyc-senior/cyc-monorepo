"use client";

import * as React from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { FeatureForm } from "@/components/projects/FeatureForm";

/** Old links (`/stories/new?storyId=…`) open that feature's form. */
function NewFeatureContent() {
  const params = useParams();
  const router = useRouter();
  const projectId = params.projectId as string;
  const legacyStoryId = useSearchParams().get("storyId");

  React.useEffect(() => {
    if (legacyStoryId) router.replace(`/projects/${projectId}/features/${legacyStoryId}/edit`);
  }, [legacyStoryId, projectId, router]);

  if (legacyStoryId) return null;
  return <FeatureForm projectId={projectId} featureId={null} />;
}

export default function NewFeaturePage() {
  return (
    <React.Suspense
      fallback={
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-10 py-12 text-center text-muted-foreground">
          Loading feature form...
        </div>
      }
    >
      <NewFeatureContent />
    </React.Suspense>
  );
}
