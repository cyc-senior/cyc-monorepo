"use client";

import * as React from "react";
import {
  ArrowDown01Icon,
  ArrowUp01Icon,
  Delete02Icon,
  DragDropVerticalIcon,
  PencilEdit02Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { HugeIcon } from "@/components/ui/huge-icon";
import { cn } from "@/lib/utils";
import { keywordLabel, type ScenarioStep } from "@/lib/scenario-steps";

/** A scenario's steps as Gherkin lines, keywords set apart. */
export function GherkinSteps({ steps }: { steps: ScenarioStep[] }) {
  return (
    <ol className="space-y-1 font-mono text-xs leading-5">
      {steps.map((step, index) => (
        <li key={index} className={cn("flex gap-2", step.keyword === "AND" && "pl-3")}>
          <span className="w-12 shrink-0 font-semibold text-primary-text">
            {keywordLabel(step.keyword)}
          </span>
          <span className="min-w-0 break-words text-foreground">{step.text}</span>
        </li>
      ))}
    </ol>
  );
}

export interface ScenarioCardProps {
  name: string;
  steps: ScenarioStep[];
  position: number;
  total: number;
  expanded: boolean;
  dragging: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onMove: (to: number) => void;
  onDragStart: () => void;
  onDragEnter: () => void;
  onDragEnd: () => void;
}

/** A saved scenario: expands to its steps, and can be dragged or moved. */
export function ScenarioCard({
  name,
  steps,
  position,
  total,
  expanded,
  dragging,
  onToggle,
  onEdit,
  onDelete,
  onMove,
  onDragStart,
  onDragEnter,
  onDragEnd,
}: ScenarioCardProps) {
  const contentId = React.useId();
  // Only a drag that starts on the handle moves the card, so text stays selectable.
  const [armed, setArmed] = React.useState(false);
  const icon = "size-7 shrink-0 cursor-pointer text-muted-foreground hover:text-foreground";

  return (
    <li
      draggable={armed}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", name);
        onDragStart();
      }}
      onDragEnter={onDragEnter}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => e.preventDefault()}
      onDragEnd={() => {
        setArmed(false);
        onDragEnd();
      }}
      className={cn(
        "rounded-[10px] border border-border bg-card transition-opacity",
        dragging && "opacity-50"
      )}
    >
      <div className="flex items-center gap-1 p-2">
        <span
          aria-hidden
          title="Drag to reorder"
          onPointerDown={() => setArmed(true)}
          onPointerUp={() => setArmed(false)}
          className="flex size-7 shrink-0 cursor-grab items-center justify-center text-muted-foreground active:cursor-grabbing"
        >
          <HugeIcon icon={DragDropVerticalIcon} size={18} />
        </span>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-controls={contentId}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-[8px] px-1 py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{name}</span>
          <span className="shrink-0 text-xs text-muted-foreground">
            {steps.length} {steps.length === 1 ? "step" : "steps"}
          </span>
          <HugeIcon
            icon={ArrowDown01Icon}
            size={16}
            className={cn("shrink-0 text-muted-foreground transition-transform", expanded && "rotate-180")}
          />
        </button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Move "${name}" up`}
          disabled={position === 0}
          onClick={() => onMove(position - 1)}
          className={icon}
        >
          <HugeIcon icon={ArrowUp01Icon} size={16} />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Move "${name}" down`}
          disabled={position === total - 1}
          onClick={() => onMove(position + 1)}
          className={icon}
        >
          <HugeIcon icon={ArrowDown01Icon} size={16} />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Edit "${name}"`}
          onClick={onEdit}
          className={icon}
        >
          <HugeIcon icon={PencilEdit02Icon} size={16} />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Delete "${name}"`}
          onClick={onDelete}
          className={cn(icon, "hover:text-destructive")}
        >
          <HugeIcon icon={Delete02Icon} size={16} />
        </Button>
      </div>
      {expanded && (
        <div id={contentId} className="border-t border-border px-4 py-3">
          <GherkinSteps steps={steps} />
        </div>
      )}
    </li>
  );
}
