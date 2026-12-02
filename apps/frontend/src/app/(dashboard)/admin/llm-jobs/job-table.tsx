"use client";

import { Fragment, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const jobKinds = {
  "design-generation": "Design generation",
  "prompt-draft": "Prompt drafting",
  "story-generation": "Story generation",
  "feedback-analysis": "Feedback analysis",
} as const;

export const statuses = {
  QUEUED: { label: "Queued", variant: "neutral" },
  RUNNING: { label: "Running", variant: "lime" },
  SUCCEEDED: { label: "Succeeded", variant: "outline" },
  FAILED: { label: "Failed", variant: "destructive" },
  CANCELLED: { label: "Cancelled", variant: "neutral" },
} as const;

export interface Job {
  id: string;
  kind: keyof typeof jobKinds;
  status: keyof typeof statuses;
  projectId: string;
  model: string | null;
  recordedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  queueState: string | null;
  progress: {
    stage?: string;
    variant?: number;
    variants?: number;
    receivedChars?: number;
    thought?: string;
  } | null;
}

const dateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "medium",
});

function JobTime({ value }: { value: string | null }) {
  return value ? (
    <time dateTime={value}>{dateFormat.format(new Date(value))}</time>
  ) : (
    "—"
  );
}

function isPending(job: Job) {
  return job.status === "QUEUED" || job.status === "RUNNING";
}

function ElapsedTime({ job, now }: { job: Job; now: number }) {
  if (!job.finishedAt && !isPending(job)) return "—";

  const start = Date.parse(job.recordedAt);
  const end = job.finishedAt ? Date.parse(job.finishedAt) : now;
  const seconds = Math.max(0, Math.floor((end - start) / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const label = [
    ...(hours ? [`${hours}h`] : []),
    ...(hours || minutes ? [`${minutes}m`] : []),
    `${seconds % 60}s`,
  ].join(" ");

  return (
    <time className="tabular-nums" dateTime={`PT${seconds}S`}>
      {label}
    </time>
  );
}

function JobDetails({ job }: { job: Job }) {
  const { progress } = job;
  return (
    <div className="space-y-4">
      <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">Job ID</dt>
          <dd className="font-mono text-xs">{job.id}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Project ID</dt>
          <dd className="font-mono text-xs">{job.projectId}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Queued</dt>
          <dd>
            <JobTime value={job.recordedAt} />
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Started</dt>
          <dd>
            <JobTime value={job.startedAt} />
          </dd>
        </div>
      </dl>
      {job.queueState === "active" && (
        <section className="space-y-2">
          <h2 className="font-medium">Live model reasoning</h2>
          {progress?.thought ? (
            <pre
              tabIndex={0}
              aria-label="Latest model reasoning"
              className="max-h-64 overflow-auto rounded-md border bg-background p-3 font-mono text-xs leading-relaxed wrap-anywhere whitespace-pre-wrap focus-visible:ring-2 focus-visible:ring-ring"
            >
              {progress.thought}
            </pre>
          ) : (
            <p className="text-muted-foreground">
              No reasoning is available for this step.
            </p>
          )}
          {progress?.receivedChars !== undefined && (
            <p className="text-muted-foreground">
              {progress.receivedChars.toLocaleString()} output characters
              received
            </p>
          )}
        </section>
      )}
    </div>
  );
}

export function JobTable({
  jobs,
  onTerminate,
}: {
  jobs: Job[];
  onTerminate: (job: Job) => void;
}) {
  const [expandedJob, setExpandedJob] = useState<string>();
  const [now, setNow] = useState(Date.now);
  const hasPending = jobs.some(isPending);
  useEffect(() => {
    if (!hasPending) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [hasPending]);

  if (!jobs.length) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>No jobs match these filters.</EmptyTitle>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <Table className="min-w-[52rem] table-fixed" aria-label="LLM jobs">
      <TableHeader className="bg-muted/40">
        <TableRow>
          <TableHead scope="col" className="w-[19%] pl-4">
            Job
          </TableHead>
          <TableHead scope="col" className="w-[16%]">
            Model
          </TableHead>
          <TableHead scope="col" className="w-[12%]">
            Status
          </TableHead>
          <TableHead scope="col" className="w-[14%]">
            Live stage
          </TableHead>
          <TableHead scope="col" className="w-[9%]">
            Elapsed
          </TableHead>
          <TableHead scope="col" className="w-[17%]">
            Finished
          </TableHead>
          <TableHead scope="col">
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {jobs.map((job) => {
          const key = `${job.kind}-${job.id}`;
          const expanded = expandedJob === key;
          const { label, variant } = statuses[job.status];
          const stage = job.progress?.stage ?? job.queueState;
          return (
            <Fragment key={key}>
              <TableRow>
                <TableCell className="py-3 pl-4">
                  <span className="block font-medium">
                    {jobKinds[job.kind]}
                  </span>
                  <span className="block font-mono text-xs text-muted-foreground">
                    {job.id.slice(0, 8)}
                  </span>
                </TableCell>
                <TableCell className="wrap-anywhere text-muted-foreground">
                  {job.model ?? "—"}
                </TableCell>
                <TableCell>
                  <Badge variant={variant}>{label}</Badge>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  <span className="capitalize">
                    {stage?.replaceAll(/[_-]/g, " ") ?? "—"}
                  </span>
                  {job.progress?.variant !== undefined &&
                    job.progress.variants !== undefined && (
                      <span className="block text-xs">
                        Variant {job.progress.variant} of{" "}
                        {job.progress.variants}
                      </span>
                    )}
                </TableCell>
                <TableCell>
                  <ElapsedTime job={job} now={now} />
                </TableCell>
                <TableCell className="text-muted-foreground">
                  <JobTime value={job.finishedAt} />
                </TableCell>
                <TableCell className="pr-4 text-right">
                  <div className="flex flex-wrap justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-expanded={expanded}
                      aria-label={`${expanded ? "Hide" : "Show"} details for ${jobKinds[job.kind]} ${job.id.slice(0, 8)}`}
                      onClick={() => setExpandedJob(expanded ? undefined : key)}
                    >
                      {expanded ? "Hide details" : "Details"}
                    </Button>
                    {isPending(job) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        aria-label={`Terminate ${jobKinds[job.kind]} ${job.id.slice(0, 8)}`}
                        onClick={() => onTerminate(job)}
                      >
                        Terminate
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
              {expanded && (
                <TableRow className="bg-muted/30 hover:bg-muted/30">
                  <TableCell colSpan={7} className="p-4">
                    <JobDetails job={job} />
                  </TableCell>
                </TableRow>
              )}
            </Fragment>
          );
        })}
      </TableBody>
    </Table>
  );
}
