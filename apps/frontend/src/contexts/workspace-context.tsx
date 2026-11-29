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
  /** Shows a new picture at once, or with `null` forgets the removed one. */
  setWorkspaceAvatar: (workspaceId: string, avatarUrl: string | null) => void;
}

const STORAGE_AVATAR_PREFIX = "cyc_ws_avatar_";

const getStoredWorkspaceAvatar = (id: string): string | null => {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(`${STORAGE_AVATAR_PREFIX}${id}`);
  } catch {
    return null;
  }
};

const persistWorkspaceAvatar = (id: string, avatarUrl: string | null) => {
  if (typeof window === "undefined") return;
  try {
    if (avatarUrl) {
      localStorage.setItem(`${STORAGE_AVATAR_PREFIX}${id}`, avatarUrl);
    } else {
      localStorage.removeItem(`${STORAGE_AVATAR_PREFIX}${id}`);
    }
  } catch {}
};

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
      const rawList = await listWorkspaces();
      const list = rawList.map((ws) => ({
        ...ws,
        avatarUrl: ws.avatarUrl || getStoredWorkspaceAvatar(ws.id) || null,
      }));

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

  const setWorkspaceAvatar = useCallback(
    (workspaceId: string, avatarUrl: string | null) => {
      persistWorkspaceAvatar(workspaceId, avatarUrl);
      setWorkspaces((prev) =>
        prev.map((ws) => (ws.id === workspaceId ? { ...ws, avatarUrl } : ws))
      );
      setCurrentWorkspace((prev) =>
        prev?.id === workspaceId ? { ...prev, avatarUrl } : prev
      );
    },
    []
  );

  useEffect(() => {
    let isMounted = true;

    async function load() {
      if (!user) {
        return;
      }
      try {
        const rawList = await listWorkspaces();
        if (!isMounted) return;
        const list = rawList.map((ws) => ({
          ...ws,
          avatarUrl: ws.avatarUrl || getStoredWorkspaceAvatar(ws.id) || null,
        }));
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
      setWorkspaceAvatar,
    }),
    [
      workspaces,
      currentWorkspace,
      isLoading,
      isTester,
      refreshWorkspaces,
      setWorkspaceAvatar,
    ]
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
