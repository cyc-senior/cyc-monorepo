"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useAuth } from "./auth-context";
import { listWorkspaces } from "@/services/workspace.service";
import { useApiDataVersion } from "@/lib/use-api-data-version";
import type { WorkspaceRole, Workspace } from "@/types/workspace";

export type { WorkspaceRole, Workspace };

interface WorkspaceContextType {
  workspaces: Workspace[];
  currentWorkspace: Workspace | null;
  setCurrentWorkspace: (ws: Workspace | null) => void;
  isLoading: boolean;
  isTester: boolean;
  refreshWorkspaces: () => Promise<Workspace[]>;
}

const WorkspaceContext = createContext<WorkspaceContextType | undefined>(
  undefined
);

/** The last workspace chosen in this browser, so a reload stays in it. */
const LAST_WORKSPACE_KEY = "cyc:last-workspace";

function readLastWorkspace(): string | null {
  try {
    return localStorage.getItem(LAST_WORKSPACE_KEY);
  } catch {
    return null;
  }
}

/** Keeps the current workspace if it still exists, else the last chosen one, else the first. */
function pickWorkspace(list: Workspace[], prev: Workspace | null): Workspace | null {
  if (list.length === 0) return null;
  const keep = prev && list.find((ws) => ws.id === prev.id);
  if (keep) return keep;
  const last = readLastWorkspace();
  return list.find((ws) => ws.id === last) ?? list[0];
}

export function WorkspaceProvider({
  initialWorkspaces = [],
  children,
}: {
  initialWorkspaces?: Workspace[];
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  // Reloads after a workspace is created, renamed or given a new picture.
  const workspacesVersion = useApiDataVersion(user ? "/workspaces" : null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>(initialWorkspaces);
  const [currentWorkspace, setCurrentWorkspace] = useState<Workspace | null>(
    initialWorkspaces.length > 0 ? initialWorkspaces[0] : null
  );
  const [isLoading, setIsLoading] = useState<boolean>(initialWorkspaces.length === 0);

  const refreshWorkspaces = useCallback(async (): Promise<Workspace[]> => {
    if (!user) {
      setWorkspaces([]);
      setCurrentWorkspace(null);
      setIsLoading(false);
      return [];
    }

    try {
      setIsLoading(true);
      // Called after a write, which already cleared the cache: a plain read
      // fetches anew and shares the request with the reload below.
      const list = await listWorkspaces();

      setWorkspaces(list);
      setCurrentWorkspace((prev) => pickWorkspace(list, prev));
      return list;
    } catch (err) {
      console.error("Failed to fetch workspaces from GET /workspaces:", err);
      setWorkspaces([]);
      setCurrentWorkspace(null);
      return [];
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    let isMounted = true;

    async function load() {
      if (!user) {
        return;
      }
      try {
        const list = await listWorkspaces();
        if (!isMounted) return;
        setWorkspaces(list);
        setCurrentWorkspace((prev) => pickWorkspace(list, prev));
      } catch (err) {
        console.error("Failed to fetch workspaces from GET /workspaces:", err);
        if (isMounted) {
          setWorkspaces([]);
          setCurrentWorkspace(null);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    load();

    return () => {
      isMounted = false;
    };
  }, [user, workspacesVersion]);

  // Remember the choice for the next reload of this browser.
  const currentId = currentWorkspace?.id;
  useEffect(() => {
    if (!currentId) return;
    try {
      localStorage.setItem(LAST_WORKSPACE_KEY, currentId);
    } catch {}
  }, [currentId]);

  // According to Figma Screen 9 Tester (Node 221:4357):
  // User is in Tester mode when they have no workspaces.
  const isTester = useMemo(() => {
    return !isLoading && workspaces.length === 0;
  }, [isLoading, workspaces]);

  const value = useMemo(
    () => ({
      workspaces,
      currentWorkspace,
      setCurrentWorkspace,
      isLoading,
      isTester,
      refreshWorkspaces,
    }),
    [workspaces, currentWorkspace, isLoading, isTester, refreshWorkspaces]
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (context === undefined) {
    throw new Error("useWorkspace must be used within a WorkspaceProvider");
  }
  return context;
}
