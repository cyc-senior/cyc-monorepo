"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  PencilEdit02Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormAlert } from "@/components/ui/form-field";
import { HugeIcon } from "@/components/ui/huge-icon";
import { Skeleton } from "@/components/ui/skeleton";
import { useStoryBreadcrumbs } from "@/components/layout/use-story-breadcrumbs";
import { designHref, parseFeatureDescription } from "@/lib/design-cycle";
import {
  createScenario,
  deleteScenario,
  getFeature,
  listPersonas,
  reorderScenarios,
  updateScenario,
  type FeatureItem,
  type PersonaItem,
  type ScenarioItem,
} from "@/lib/project-client";
import { ScenarioBuilder } from "./ScenarioBuilder";
import { ScenarioCard } from "./ScenarioCard";

function moved<T>(items: T[], from: number, to: number): T[] {
  const next = items.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

const DEVICE_LABELS: Record<string, string> = {
  DESKTOP: "Desktop",
  MOBILE: "Mobile",
  TABLET: "Tablet",
};

function Summary({
  projectId,
  feature,
  personas,
}: {
  projectId: string;
  feature: FeatureItem;
  personas: PersonaItem[];
}) {
  const details = parseFeatureDescription(feature.description);
  const targeted = personas.filter((p) => feature.personaIds?.includes(p.id));
  const narrative = [
    details.role && `As a ${details.role}`,
    details.want && `I want to ${details.want}`,
    details.benefit && `So that ${details.benefit}`,
  ].filter(Boolean) as string[];
  const rows: Array<[string, string]> = [
    ["Problem", feature.problemStatement ?? ""],
    ["Personas", targeted.map((p) => p.name).join(", ")],
    ["Screens", details.screens.join(", ")],
    ["Devices", details.devices.map((d) => DEVICE_LABELS[d] ?? d).join(", ")],
    ["Success measure", feature.acceptanceCriteria ?? ""],
  ];

  return (
    <section className="space-y-4 rounded-[14px] border border-border bg-card p-6 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 className="font-heading text-xl font-medium text-foreground">Feature</h2>
          {narrative.map((line) => (
            <p key={line} className="text-sm text-muted-foreground">
              {line}
            </p>
          ))}
        </div>
        <Button
          variant="outline"
          asChild
          className="h-8 shrink-0 cursor-pointer gap-1.5 rounded-[10px] border-border px-2.5 text-sm font-medium hover:bg-muted"
        >
          <Link href={`/projects/${projectId}/features/${feature.id}/edit`}>
            <HugeIcon icon={PencilEdit02Icon} size={16} />
            <span>Edit</span>
          </Link>
        </Button>
      </div>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-[120px_1fr]">
        {rows
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <React.Fragment key={label}>
              <dt className="text-xs font-medium text-muted-foreground sm:pt-0.5">{label}</dt>
              <dd className="min-w-0 whitespace-pre-wrap break-words text-sm text-foreground">
                {value}
              </dd>
            </React.Fragment>
          ))}
      </dl>
    </section>
  );
}

/** A feature and its acceptance scenarios, where the scenarios are written. */
export function FeatureDetail({ projectId, featureId }: { projectId: string; featureId: string }) {
  useStoryBreadcrumbs(projectId, featureId, "Scenarios");

  const [feature, setFeature] = React.useState<FeatureItem | null>(null);
  const [scenarios, setScenarios] = React.useState<ScenarioItem[]>([]);
  const [personas, setPersonas] = React.useState<PersonaItem[]>([]);
  const [loadFailed, setLoadFailed] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [expandedId, setExpandedId] = React.useState<string | null>(null);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [deleting, setDeleting] = React.useState<ScenarioItem | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [draggingId, setDraggingId] = React.useState<string | null>(null);
  /** The order on the server, to return to if saving a new one fails. */
  const savedOrder = React.useRef<ScenarioItem[]>([]);

  React.useEffect(() => {
    let current = true;
    Promise.all([getFeature(projectId, featureId), listPersonas(projectId).catch(() => [])])
      .then(([loaded, personaList]) => {
        if (!current) return;
        const list = loaded.scenarios ?? [];
        savedOrder.current = list;
        setFeature(loaded);
        setScenarios(list);
        setPersonas(personaList);
      })
      .catch(() => current && setLoadFailed(true));
    return () => {
      current = false;
    };
  }, [projectId, featureId]);

  const saveOrder = async (next: ScenarioItem[]) => {
    const ids = next.map((s) => s.id);
    if (ids.join() === savedOrder.current.map((s) => s.id).join()) return;
    setError(null);
    try {
      const saved = await reorderScenarios(projectId, featureId, ids);
      savedOrder.current = saved;
      setScenarios(saved);
    } catch {
      setScenarios(savedOrder.current);
      setError("Couldn't save the new order. Try again.");
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setIsDeleting(true);
    setError(null);
    try {
      await deleteScenario(projectId, featureId, deleting.id);
      const remove = (list: ScenarioItem[]) => list.filter((s) => s.id !== deleting.id);
      savedOrder.current = remove(savedOrder.current);
      setScenarios(remove);
    } catch {
      setError("Couldn't delete the scenario. Try again.");
    } finally {
      setIsDeleting(false);
      setDeleting(null);
    }
  };

  if (loadFailed) {
    return (
      <div className="space-y-4 p-10 text-center">
        <p className="text-sm text-muted-foreground">This feature couldn&apos;t be loaded.</p>
        <Button variant="outline" asChild className="h-8 rounded-[10px] px-3 text-sm">
          <Link href={`/projects/${projectId}/features`}>Back to features</Link>
        </Button>
      </div>
    );
  }
  if (!feature) {
    return (
      <div className="space-y-4 p-10" aria-busy="true">
        <Skeleton className="h-10 w-2/3 rounded-[10px]" />
        <Skeleton className="h-40 w-full rounded-[14px]" />
        <Skeleton className="h-64 w-full rounded-[14px]" />
      </div>
    );
  }

  const designs = designHref(projectId, feature);
  const hasDesigns = Boolean(designs && (feature.designCycle?.variantCount ?? 0) > 0);
  const canContinue = scenarios.length > 0;

  return (
    <div className="flex w-full flex-col gap-6 p-6 sm:p-10">
      <div className="space-y-1.5">
        <h1 className="break-words font-heading text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
          {feature.title}
        </h1>
        <p className="text-base leading-relaxed text-muted-foreground">
          Describe how you know this feature works, one scenario at a time. AI designs for these,
          and both A and B must let a user complete them.
        </p>
      </div>

      <FormAlert message={error} />

      <Summary projectId={projectId} feature={feature} personas={personas} />

      <section className="space-y-4 rounded-[14px] border border-border bg-card p-6 shadow-xs">
        <h2 className="font-heading text-xl font-medium text-foreground">
          Scenarios{" "}
          {scenarios.length > 0 && (
            <span className="text-base text-muted-foreground">({scenarios.length})</span>
          )}
        </h2>

        {scenarios.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No scenarios yet. Write the first one below. You need at least one before the prompt.
          </p>
        ) : (
          <ul className="space-y-2">
            {scenarios.map((scenario, position) =>
              scenario.id === editingId ? (
                <li key={scenario.id} className="rounded-[10px] border border-border p-4">
                  <ScenarioBuilder
                    initial={scenario}
                    submitLabel="Save changes"
                    onCancel={() => setEditingId(null)}
                    onSave={async (values) => {
                      const saved = await updateScenario(projectId, featureId, scenario.id, values);
                      const replace = (list: ScenarioItem[]) =>
                        list.map((s) => (s.id === saved.id ? saved : s));
                      savedOrder.current = replace(savedOrder.current);
                      setScenarios(replace);
                      setEditingId(null);
                      setExpandedId(saved.id);
                    }}
                  />
                </li>
              ) : (
                <ScenarioCard
                  key={scenario.id}
                  name={scenario.name}
                  steps={scenario.steps}
                  position={position}
                  total={scenarios.length}
                  expanded={scenario.id === expandedId}
                  dragging={scenario.id === draggingId}
                  onToggle={() => setExpandedId(scenario.id === expandedId ? null : scenario.id)}
                  onEdit={() => setEditingId(scenario.id)}
                  onDelete={() => setDeleting(scenario)}
                  onMove={(to) => {
                    const next = moved(scenarios, position, to);
                    setScenarios(next);
                    void saveOrder(next);
                  }}
                  onDragStart={() => setDraggingId(scenario.id)}
                  onDragEnter={() => {
                    if (!draggingId || draggingId === scenario.id) return;
                    const from = scenarios.findIndex((s) => s.id === draggingId);
                    if (from !== -1) setScenarios(moved(scenarios, from, position));
                  }}
                  onDragEnd={() => {
                    setDraggingId(null);
                    void saveOrder(scenarios);
                  }}
                />
              )
            )}
          </ul>
        )}

        {/* Hidden while a scenario is edited: the two forms share field ids. */}
        <div hidden={editingId !== null} className="space-y-3 border-t border-border pt-4">
          <h3 className="text-sm font-semibold text-foreground">New scenario</h3>
          <ScenarioBuilder
            submitLabel="Save scenario"
            onSave={async (values) => {
              const created = await createScenario(projectId, featureId, values);
              savedOrder.current = [...savedOrder.current, created];
              setScenarios((list) => [...list, created]);
            }}
          />
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <Button
          variant="ghost"
          asChild
          className="h-8 cursor-pointer rounded-[10px] px-3 text-sm font-medium text-foreground hover:bg-muted"
        >
          <Link href={`/projects/${projectId}/features`}>
            <HugeIcon icon={ArrowLeft01Icon} size={16} />
            <span>Back</span>
          </Link>
        </Button>

        {hasDesigns && designs ? (
          <Button
            asChild
            className="h-8 cursor-pointer gap-2 rounded-[10px] bg-[#9ae600] px-4 text-sm font-medium text-[#35530e] shadow-2xs hover:bg-[#8ee000]"
          >
            <Link href={designs}>
              <span>Open designs</span>
              <HugeIcon icon={ArrowRight01Icon} size={16} />
            </Link>
          </Button>
        ) : canContinue ? (
          <Button
            asChild
            className="h-8 cursor-pointer gap-2 rounded-[10px] bg-[#9ae600] px-4 text-sm font-medium text-[#35530e] shadow-2xs hover:bg-[#8ee000]"
          >
            <Link href={`/projects/${projectId}/features/${featureId}/prompt`}>
              <span>Next: review prompt</span>
              <HugeIcon icon={ArrowRight01Icon} size={16} />
            </Link>
          </Button>
        ) : (
          <div className="flex items-center gap-3">
            <span id="next-hint" className="text-xs text-muted-foreground">
              Save at least one scenario first.
            </span>
            <Button
              type="button"
              disabled
              aria-describedby="next-hint"
              className="h-8 gap-2 rounded-[10px] bg-[#9ae600] px-4 text-sm font-medium text-[#35530e] shadow-2xs"
            >
              <span>Next: review prompt</span>
              <HugeIcon icon={ArrowRight01Icon} size={16} />
            </Button>
          </div>
        )}
      </div>

      <Dialog open={deleting !== null} onOpenChange={(open) => !open && !isDeleting && setDeleting(null)}>
        <DialogContent className="rounded-[14px] sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete this scenario?</DialogTitle>
            <DialogDescription>
              &ldquo;{deleting?.name}&rdquo; and its steps will be removed from this feature.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={isDeleting} onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" disabled={isDeleting} onClick={() => void confirmDelete()}>
              {isDeleting ? "Deleting…" : "Delete scenario"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
