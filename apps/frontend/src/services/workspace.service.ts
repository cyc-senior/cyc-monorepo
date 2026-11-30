import { api, apiFetchWithCache, CACHE_MINUTES } from "@/lib/api-client";
import type {
  WorkspaceRole,
  PaginatedWorkspacesResponse,
  Workspace,
} from "@/types/workspace";

/**
 * Fetches all workspaces the current user belongs to.
 */
export async function listWorkspaces(
  options: { fresh?: boolean } = {}
): Promise<Workspace[]> {
  // Backend: WorkspaceDto now includes `avatarUrl`; the returned URL is a
  // public picture endpoint backed by the workspace's stored blob.
  const payload = await apiFetchWithCache<PaginatedWorkspacesResponse | Workspace[]>(
    "/workspaces",
    { cacheMinutes: CACHE_MINUTES.stable, forceRefresh: options.fresh }
  );
  return Array.isArray(payload) ? payload : payload?.data || [];
}

/**
 * Creates a new workspace; the caller automatically becomes its ADMIN.
 */
export async function createWorkspace(name: string): Promise<Workspace> {
  // Backend: accepts an optional PNG/JPEG `avatarUrl` data URL; the caller
  // automatically becomes its ADMIN.
  const response = await api.post<Workspace>("/workspaces", { name });
  return response.data;
}

/**
 * Updates a workspace name.
 */
export async function updateWorkspace(
  workspaceId: string,
  name: string
): Promise<Workspace> {
  const response = await api.patch<Workspace>(`/workspaces/${workspaceId}`, {
    name,
  });
  return response.data;
}

/**
 * Uploads an avatar picture for a workspace.
 */
export async function uploadWorkspacePicture(
  workspaceId: string,
  file: File
): Promise<void> {
  const formData = new FormData();
  formData.append("file", file);

  // Backend: POST /workspaces/:workspaceId/picture accepts a PNG/JPEG
  // multipart `file` (max 1 MiB) and rotates the public avatar key.
  await api.post(`/workspaces/${workspaceId}/picture`, formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
}

/**
 * Removes a workspace's picture.
 */
export async function removeWorkspacePicture(
  workspaceId: string
): Promise<void> {
  // Backend: DELETE /workspaces/:workspaceId/picture (204, also when none).
  await api.delete(`/workspaces/${workspaceId}/picture`);
}

/**
 * Invites a user by email to join a workspace.
 */
export async function inviteWorkspaceMember(
  workspaceId: string,
  email: string,
  role: WorkspaceRole = "MEMBER"
): Promise<void> {
  // Backend: unregistered emails become pending invitations (no email sent);
  // the invitee accepts them after signing in.
  await api.post(`/workspaces/${workspaceId}/members`, {
    email,
    role,
  });
}
