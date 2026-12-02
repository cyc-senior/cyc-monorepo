"use client";

import axios from "axios";
import { Fragment, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/contexts/auth-context";
import { apiFetch } from "@/lib/api-client";

const jobKinds = {
  "design-generation": "Design generation",
  "prompt-draft": "Prompt drafting",
  "story-generation": "Story generation",
  "feedback-analysis": "Feedback analysis",
} as const;

const statuses = {
  QUEUED: { label: "Queued", variant: "neutral" },
  RUNNING: { label: "Running", variant: "lime" },
  SUCCEEDED: { label: "Succeeded", variant: "outline" },
  FAILED: { label: "Failed", variant: "destructive" },
  CANCELLED: { label: "Cancelled", variant: "neutral" },
} as const;

interface Job {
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
    thoughtChars?: number;
    thought?: string;
  } | null;
}

interface JobPage {
  jobs: Job[];
  hasNextPage: boolean;
}

const dateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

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
          <dt className="text-muted-foreground">Started</dt>
          <dd>
            {job.startedAt ? dateFormat.format(new Date(job.startedAt)) : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Finished</dt>
          <dd>
            {job.finishedAt ? dateFormat.format(new Date(job.finishedAt)) : "—"}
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
              className="max-h-64 max-w-full overflow-auto rounded-md border bg-background p-3 font-mono text-xs leading-relaxed wrap-anywhere whitespace-pre-wrap focus-visible:ring-2 focus-visible:ring-ring"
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

function JobResults({
  kind,
  status,
  page,
  onPageChange,
}: {
  kind: string;
  status: string;
  page: number;
  onPageChange: (page: number) => void;
}) {
  const [data, setData] = useState<JobPage | null>(null);
  const [error, setError] = useState<string>();
  const [refreshedAt, setRefreshedAt] = useState<Date>();
  const [expandedJob, setExpandedJob] = useState<string>();

  useEffect(() => {
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout>;

    async function refresh() {
      if (abort.signal.aborted) return;
      if (!document.hidden) {
        try {
          const result = await apiFetch<JobPage>("/admin/llm-jobs", {
            params: {
              kind: kind || undefined,
              status: status || undefined,
              page,
            },
            signal: abort.signal,
            timeout: 10_000,
          });
          if (abort.signal.aborted) return;
          setData(result);
          setRefreshedAt(new Date());
          setError(undefined);
        } catch (err) {
          if (abort.signal.aborted) return;
          const code = axios.isAxiosError(err)
            ? err.response?.status
            : undefined;
          if (code === 401 || code === 403) {
            setData(null);
            setRefreshedAt(undefined);
            setError("Platform admin access is required.");
            return;
          }
          setError("Could not refresh jobs. Retrying automatically.");
        }
      }
      timer = setTimeout(refresh, 3_000);
    }

    void refresh();
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, [kind, page, status]);

  return (
    <>
      {error && (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm"
        >
          {error}
        </p>
      )}
      {!data && !error && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading jobs…
        </p>
      )}
      {data && (
        <div className="overflow-hidden rounded-xl border bg-card">
          <Table className="min-w-[36rem]" aria-label="LLM jobs">
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead scope="col" className="pl-4">
                  Job
                </TableHead>
                <TableHead scope="col">Status</TableHead>
                <TableHead scope="col">Live stage</TableHead>
                <TableHead scope="col">Recorded</TableHead>
                <TableHead scope="col">
                  <span className="sr-only">Details</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.jobs.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={5}
                    className="px-4 py-10 text-center text-muted-foreground"
                  >
                    {page > 1
                      ? "No jobs remain on this page."
                      : "No jobs match these filters."}
                  </TableCell>
                </TableRow>
              )}
              {data.jobs.map((job) => {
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
                        <span className="block text-xs text-muted-foreground">
                          {job.model ?? job.id.slice(0, 8)}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge variant={variant}>{label}</Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        <span className="capitalize">
                          {stage?.replaceAll(/[_-]/g, " ") ?? "—"}
                        </span>
                        {job.progress?.variant !== undefined && (
                          <span className="block text-xs">
                            Variant {job.progress.variant} of{" "}
                            {job.progress.variants}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground">
                        <time dateTime={job.recordedAt}>
                          {dateFormat.format(new Date(job.recordedAt))}
                        </time>
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-expanded={expanded}
                          aria-label={`${expanded ? "Hide" : "Show"} details for ${jobKinds[job.kind]} ${job.id.slice(0, 8)}`}
                          onClick={() =>
                            setExpandedJob(expanded ? undefined : key)
                          }
                        >
                          {expanded ? "Hide details" : "Details"}
                        </Button>
                      </TableCell>
                    </TableRow>
                    {expanded && (
                      <TableRow className="bg-muted/30 hover:bg-muted/30">
                        <TableCell colSpan={5} className="p-4">
                          <JobDetails job={job} />
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-sm text-muted-foreground">
            <span>Updated {refreshedAt?.toLocaleTimeString()}</span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                onClick={() => onPageChange(page - 1)}
                disabled={page === 1}
              >
                Previous
              </Button>
              <span>Page {page}</span>
              <Button
                variant="outline"
                onClick={() => onPageChange(page + 1)}
                disabled={!data.hasNextPage}
              >
                Next
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function JobObserver() {
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const selectClass =
    "h-9 rounded-md border bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <>
      <div className="flex flex-wrap gap-3">
        <label className="grid gap-1 text-sm font-medium">
          Job type
          <select
            className={selectClass}
            value={kind}
            onChange={(event) => {
              setKind(event.target.value);
              setPage(1);
            }}
          >
            <option value="">All job types</option>
            {Object.entries(jobKinds).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Status
          <select
            className={selectClass}
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            {Object.entries(statuses).map(([value, { label }]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <JobResults
        key={`${kind}:${status}:${page}`}
        kind={kind}
        status={status}
        page={page}
        onPageChange={setPage}
      />
    </>
  );
}

export default function LlmJobsPage() {
  const { user, isLoading } = useAuth();

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">LLM jobs</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Monitor job status and live model activity across workspaces.
        </p>
      </header>
      {isLoading ? (
        <p role="status" className="text-sm text-muted-foreground">
          Checking access…
        </p>
      ) : user?.isPlatformAdmin ? (
        <JobObserver key={user.id} />
      ) : user ? (
        <p role="alert" className="text-sm">
          Platform admin access is required.
        </p>
      ) : null}
    </div>
  );
}
