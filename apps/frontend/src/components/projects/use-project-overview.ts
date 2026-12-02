"use client";

import * as React from "react";
import {
  getProjectById,
  listUserStories,
  listTestSessions,
  listReports,
  listAuditLogs,
  ProjectDetails,
  UserStoryItem,
  TestSessionItem,
  ReportItem,
  AuditLogItem,
} from "@/lib/project-client";
import { useApiDataVersion } from "@/lib/use-api-data-version";

interface ProjectDataCache {
  project: ProjectDetails;
  stories: UserStoryItem[];
  sessions: TestSessionItem[];
  reports: ReportItem[];
  auditLogs: AuditLogItem[];
  timestamp: number;
}

/** Last data per project, so switching tabs shows it at once while refreshing. */
const projectDataCache = new Map<string, ProjectDataCache>();

/**
 * A project with its stories, test sessions, reports and activity, for the
 * project's landing tabs. Cached data is shown immediately and refreshed.
 */
export function useProjectOverview(projectId: string) {
  const cachedData = projectDataCache.get(projectId);

  const [project, setProject] = React.useState<ProjectDetails | null>(
    cachedData ? cachedData.project : null
  );
  const [stories, setStories] = React.useState<UserStoryItem[]>(
    cachedData ? cachedData.stories : []
  );
  const [sessions, setSessions] = React.useState<TestSessionItem[]>(
    cachedData ? cachedData.sessions : []
  );
  const [reports, setReports] = React.useState<ReportItem[]>(
    cachedData ? cachedData.reports : []
  );
  const [auditLogs, setAuditLogs] = React.useState<AuditLogItem[]>(
    cachedData ? cachedData.auditLogs : []
  );
  // Only show initial loading state if we have no cached data at all
  const [isLoading, setIsLoading] = React.useState(!cachedData);
  // Any write to this project (an edit, a new story, a finished generation)
  // reloads the tabs; the cached data stays on screen meanwhile.
  const projectVersion = useApiDataVersion(projectId && `/projects/${projectId}`);

  React.useEffect(() => {
    let active = true;

    async function loadData() {
      // Do not flash full-screen loading if we already have cached data
      if (!projectDataCache.has(projectId)) {
        setIsLoading(true);
      }
      try {
        const [proj, userStories, testSessions, reportItems, logs] = await Promise.all([
          getProjectById(projectId),
          listUserStories(projectId).catch(() => []),
          listTestSessions(projectId).catch(() => []),
          listReports(projectId).catch(() => []),
          listAuditLogs(projectId).catch(() => []),
        ]);

        if (!active) return;

        projectDataCache.set(projectId, {
          project: proj,
          stories: userStories,
          sessions: testSessions,
          reports: reportItems,
          auditLogs: logs,
          timestamp: Date.now(),
        });

        setProject(proj);
        setStories(userStories);
        setSessions(testSessions);
        setReports(reportItems);
        setAuditLogs(logs);
      } catch (err) {
        console.error("Failed to load project:", err);
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    if (projectId) {
      loadData();
    }

    return () => {
      active = false;
    };
  }, [projectId, projectVersion]);

  React.useEffect(() => {
    if (project?.role !== "DESIGNER") return;
    const abort = new AbortController();
    let loading = false;
    const timer = setInterval(async () => {
      if (document.hidden || loading) return;
      loading = true;
      try {
        const logs = await listAuditLogs(projectId, abort.signal);
        if (abort.signal.aborted) return;
        setAuditLogs(logs);
      } catch {
        // Keep the last successful activity snapshot until the next refresh.
      } finally {
        loading = false;
      }
    }, 10_000);
    return () => {
      abort.abort();
      clearInterval(timer);
    };
  }, [projectId, project?.role]);

  /** Shows (and caches) the project as returned by an update. */
  const projectUpdated = React.useCallback(
    (updated: ProjectDetails) => {
      setProject(updated);
      const existing = projectDataCache.get(projectId);
      if (existing) {
        projectDataCache.set(projectId, { ...existing, project: updated });
      }
    },
    [projectId]
  );

  /** Drops a deleted story from the lists (and the cache). */
  const storyDeleted = React.useCallback(
    (storyId: string) => {
      setStories((prev) => prev.filter((s) => s.id !== storyId));
      const existing = projectDataCache.get(projectId);
      if (existing) {
        projectDataCache.set(projectId, {
          ...existing,
          stories: existing.stories.filter((s) => s.id !== storyId),
        });
      }
    },
    [projectId]
  );

  return { project, stories, sessions, reports, auditLogs, isLoading, projectUpdated, storyDeleted };
}
