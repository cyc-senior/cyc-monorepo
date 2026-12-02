"use client";

import axios from "axios";
import { useEffect, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/auth-context";
import { apiFetch } from "@/lib/api-client";
import { Job, jobKinds, JobTable, statuses } from "./job-table";

interface JobPage {
  jobs: Job[];
  hasNextPage: boolean;
}

function ErrorNotice({ children }: { children: string }) {
  return (
    <Alert variant="destructive">
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}

function TerminateDialog({
  job,
  onClose,
  onTerminated,
  onAccessLost,
}: {
  job: Job;
  onClose: () => void;
  onTerminated: () => void;
  onAccessLost: () => void;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>();

  async function terminate() {
    setSubmitting(true);
    setError(undefined);
    try {
      await apiFetch(`/admin/llm-jobs/${job.kind}/${job.id}/terminate`, {
        method: "POST",
        timeout: 10_000,
      });
      onTerminated();
    } catch (err) {
      const code = axios.isAxiosError(err) ? err.response?.status : undefined;
      if (code === 401 || code === 403) {
        onAccessLost();
        return;
      }
      setError(
        code === 409
          ? "This job has already finished or been cancelled."
          : "Could not terminate the job. Check its status before trying again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !submitting) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Terminate this job?</DialogTitle>
          <DialogDescription>
            Stop {jobKinds[job.kind].toLowerCase()} {job.id.slice(0, 8)}. The
            termination will appear in project activity.
          </DialogDescription>
        </DialogHeader>
        {error && <ErrorNotice>{error}</ErrorNotice>}
        <DialogFooter>
          <Button
            variant="outline"
            autoFocus
            disabled={submitting}
            onClick={onClose}
          >
            Keep job
          </Button>
          <Button
            variant="destructive"
            disabled={submitting}
            onClick={terminate}
          >
            {submitting ? "Terminating…" : "Terminate job"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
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
  const [target, setTarget] = useState<Job>();
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [accessLost, setAccessLost] = useState(false);
  const [notice, setNotice] = useState<string>();

  useEffect(() => {
    if (accessLost) return;
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout>;

    async function refresh() {
      if (abort.signal.aborted) return;
      if (!document.hidden) {
        try {
          const result = await apiFetch<JobPage>("/admin/llm-jobs", {
            params: {
              kind: kind === "all" ? undefined : kind,
              status: status === "all" ? undefined : status,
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
            setAccessLost(true);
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
  }, [accessLost, kind, page, status, refreshVersion]);

  if (accessLost)
    return <ErrorNotice>Platform admin access is required.</ErrorNotice>;

  return (
    <>
      {error && <ErrorNotice>{error}</ErrorNotice>}
      {notice && (
        <p role="status" className="text-sm text-muted-foreground">
          {notice}
        </p>
      )}
      {!data && !error && (
        <Skeleton
          className="h-40 w-full"
          role="status"
          aria-label="Loading jobs"
        />
      )}
      {data && (
        <Card className="gap-0 overflow-hidden py-0">
          <CardContent className="px-0">
            <JobTable jobs={data.jobs} onTerminate={setTarget} />
          </CardContent>
          <CardFooter className="flex-wrap justify-between gap-3 border-t px-4 py-3 text-sm text-muted-foreground">
            <span>Updated {refreshedAt?.toLocaleTimeString()}</span>
            <nav aria-label="Job pages" className="flex items-center gap-2">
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
            </nav>
          </CardFooter>
        </Card>
      )}
      {target && (
        <TerminateDialog
          job={target}
          onClose={() => setTarget(undefined)}
          onAccessLost={() => setAccessLost(true)}
          onTerminated={() => {
            setTarget(undefined);
            setNotice("Job terminated.");
            setData(
              (current) =>
                current && {
                  ...current,
                  jobs: current.jobs.filter(
                    (job) => job.id !== target.id || job.kind !== target.kind,
                  ),
                },
            );
            setRefreshVersion((version) => version + 1);
          }}
        />
      )}
    </>
  );
}

function JobObserver() {
  const [kind, setKind] = useState("all");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);

  return (
    <>
      <div className="flex flex-wrap gap-3">
        <div className="grid gap-1">
          <Label htmlFor="job-kind">Job type</Label>
          <Select
            value={kind}
            onValueChange={(value) => {
              setKind(value);
              setPage(1);
            }}
          >
            <SelectTrigger id="job-kind">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All job types</SelectItem>
              {Object.entries(jobKinds).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1">
          <Label htmlFor="job-status">Status</Label>
          <Select
            value={status}
            onValueChange={(value) => {
              setStatus(value);
              setPage(1);
            }}
          >
            <SelectTrigger id="job-status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {Object.entries(statuses).map(([value, { label }]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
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
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-8 sm:px-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">LLM jobs</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Monitor job status and live model activity across workspaces.
        </p>
      </header>
      {isLoading ? (
        <Skeleton
          className="h-40 w-full"
          role="status"
          aria-label="Checking access"
        />
      ) : user?.isPlatformAdmin ? (
        <JobObserver key={user.id} />
      ) : user ? (
        <ErrorNotice>Platform admin access is required.</ErrorNotice>
      ) : null}
    </div>
  );
}
