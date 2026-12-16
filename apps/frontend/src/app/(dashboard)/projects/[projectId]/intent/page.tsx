"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { DesignIntentForm } from "@/components/projects/DesignIntentForm";

/** Edit the project's design intent (no wizard progress). */
export default function DesignIntentPage() {
  const params = useParams();
  const router = useRouter();
  const projectId = params.projectId as string;

  return (
    <div className="p-6 sm:p-10 space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-3xl font-heading font-medium tracking-tight text-foreground">
            Design intent
          </h1>
          <p className="text-sm text-muted-foreground">
            AI uses this for every A/B it builds in this project. You can change it anytime.
          </p>
        </div>
        <Button
          variant="outline"
          asChild
          className="h-8 rounded-[10px] border-border px-3 text-sm font-medium"
        >
          <Link href={`/projects/${projectId}/intent/preview`}>Preview design system</Link>
        </Button>
      </div>
      <DesignIntentForm
        projectId={projectId}
        mode="edit"
        backHref={`/projects/${projectId}`}
        onSaved={() => router.push(`/projects/${projectId}`)}
      />
    </div>
  );
}
