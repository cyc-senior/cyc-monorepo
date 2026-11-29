import { api, apiFetchWithCache, CACHE_MINUTES } from "@/lib/api-client";
import type {
  CreateProjectPayload,
  ProjectsResponse,
  ProjectWithRole,
} from "@/types/project";

/**
 * Lists all projects in the given workspace.
 */
export async function listWorkspaceProjects(
  workspaceId: string,
  options: { fresh?: boolean } = {}
): Promise<ProjectWithRole[]> {
  // Backend: ProjectWithRoleDto includes dashboard summaries (active round,
  // tester progress, variant count, status badge, attention flag, members and
  // the latest design thumbnail) in addition to the basic project fields.
  // Cached: the projects page, sidebar count and sidebar tree all read it.
  const payload = await apiFetchWithCache<ProjectsResponse | ProjectWithRole[]>(
    `/workspaces/${workspaceId}/projects`,
    { cacheMinutes: CACHE_MINUTES.shared, forceRefresh: options.fresh }
  );
  return Array.isArray(payload) ? payload : payload?.data || [];
}

/**
 * Creates a new project in the given workspace.
 */
export async function createProject(
  workspaceId: string,
  payload: CreateProjectPayload
): Promise<ProjectWithRole> {
  // Backend: platforms is optional at creation (defaults to DESKTOP) so Step 1
  // can collect only the brief; it can be refined with PATCH later.
  const response = await api.post<ProjectWithRole>(
    `/workspaces/${workspaceId}/projects`,
    payload
  );
  return response.data;
}
