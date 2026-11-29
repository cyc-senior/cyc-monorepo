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
      setCurrentWorkspace((prev) => {
        if (list.length === 0) return null;
        if (prev) {
          const matched = list.find((ws) => ws.id === prev.id);
          if (matched) return matched;
        }
        return list[0];
      });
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
        setCurrentWorkspace((prev) => {
          if (list.length === 0) return null;
          if (prev) {
            const matched = list.find((ws) => ws.id === prev.id);
            if (matched) return matched;
          }
          return list[0];
        });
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
