import axios, {
  AxiosError,
  AxiosInstance,
  AxiosRequestConfig,
  AxiosResponse,
  InternalAxiosRequestConfig,
} from "axios";
import { AuthTokens } from "@/types/auth";

const rawApiUrl =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api";
export const API_URL = rawApiUrl.endsWith("/api")
  ? rawApiUrl
  : `${rawApiUrl.replace(/\/$/, "")}/api`;

let inMemoryToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;
let initialRefreshAttempted = false;

// Queue of pending requests waiting for an ongoing token refresh
let pendingQueue: Array<(token: string | null) => void> = [];

function processQueue(token: string | null) {
  pendingQueue.forEach((callback) => callback(token));
  pendingQueue = [];
}

/**
 * Cross-tab coordination channel for synchronized token refreshes.
 */
const authChannel: BroadcastChannel | null =
  typeof window !== "undefined" && "BroadcastChannel" in window
    ? new BroadcastChannel("cyc_auth_channel")
    : null;

if (authChannel) {
  authChannel.onmessage = (event: MessageEvent) => {
    if (event.data?.type === "TOKEN_REFRESHED" && event.data.token) {
      inMemoryToken = event.data.token;
    }
    // A write in another tab: clear (and refresh) the same reads here.
    if (event.data?.type === "API_WRITE" && typeof event.data.url === "string") {
      invalidateAfterWrite(event.data.url);
    }
  };
}

/**
 * Retrieves the current in-memory access token.
 */
export function getAccessToken(): string | null {
  return inMemoryToken;
}

/**
 * Updates the in-memory access token.
 */
export function setAccessToken(token: string | null) {
  inMemoryToken = token;
  // Signed out: drop cached responses so the next account can't see them.
  if (token === null) {
    clearApiCache();
  }
}

/**
 * Extended Axios request configuration supporting CYC options.
 */
export interface CustomRequestConfig extends AxiosRequestConfig {
  skipAuth?: boolean;
  cacheMinutes?: number;
  forceRefresh?: boolean;
  body?: unknown; // Fetch-compatible alias for data
  /** A POST that only computes an answer: it changes nothing, so no cached reads are cleared. */
  readOnly?: boolean;
  _retry?: boolean;
}

/**
 * Base Axios instance for CYC API.
 */
export const api: AxiosInstance = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

/**
 * Attempts to obtain a new access token using the HTTP-only refresh cookie.
 */
export async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      // Use raw axios to prevent interceptor loops
      const response = await axios.post<AuthTokens>(
        `${API_URL}/auth/refresh`,
        {},
        { withCredentials: true }
      );

      const token = response.data.accessToken;
      setAccessToken(token);
      authChannel?.postMessage({ type: "TOKEN_REFRESHED", token });
      processQueue(token);
      return token;
    } catch (err: unknown) {
      processQueue(null);
      // Only wipe session if the server explicitly reports unauthenticated (401/403)
      if (
        axios.isAxiosError(err) &&
        (err.response?.status === 401 || err.response?.status === 403)
      ) {
        setAccessToken(null);
      }
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

// Request Interceptor: attach Bearer token or wait if refresh is in flight
api.interceptors.request.use(
  async (config: InternalAxiosRequestConfig & { skipAuth?: boolean }) => {
    if (config.skipAuth) {
      return config;
    }

    // On browser page load/refresh, obtain the initial access token before firing requests
    if (
      !inMemoryToken &&
      !initialRefreshAttempted &&
      typeof window !== "undefined"
    ) {
      initialRefreshAttempted = true;
      await refreshAccessToken();
    }

    // If an initial refresh or token rotation is in flight, wait for it
    if (refreshPromise) {
      const refreshedToken = await refreshPromise;
      if (refreshedToken) {
        config.headers.set("Authorization", `Bearer ${refreshedToken}`);
      }
      return config;
    }

    if (inMemoryToken) {
      config.headers.set("Authorization", `Bearer ${inMemoryToken}`);
    }
    return config;
  },
  (error: AxiosError) => Promise.reject(error)
);

// Response Interceptor: a successful write clears the cached reads it affects,
// so callers never need to invalidate by hand.
api.interceptors.response.use((response: AxiosResponse) => {
  const method = (response.config.method || "get").toLowerCase();
  const readOnly = (response.config as CustomRequestConfig).readOnly;
  if (method !== "get" && method !== "head" && method !== "options" && !readOnly) {
    const url = response.config.url || "";
    invalidateAfterWrite(url);
    authChannel?.postMessage({ type: "API_WRITE", url });
  }
  return response;
});

// Response Interceptor: handle 401 transparent token refresh
api.interceptors.response.use(
  (response: AxiosResponse) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as
      | (InternalAxiosRequestConfig & { _retry?: boolean; skipAuth?: boolean })
      | undefined;

    if (
      originalRequest &&
      error.response?.status === 401 &&
      !originalRequest._retry &&
      !originalRequest.skipAuth
    ) {
      originalRequest._retry = true;

      // If refresh is already in-flight, queue up behind it
      if (refreshPromise) {
        return new Promise((resolve, reject) => {
          pendingQueue.push((token) => {
            if (token) {
              originalRequest.headers.set("Authorization", `Bearer ${token}`);
              resolve(api(originalRequest));
            } else {
              reject(error);
            }
          });
        });
      }

      const newToken = await refreshAccessToken();
      if (newToken) {
        originalRequest.headers.set("Authorization", `Bearer ${newToken}`);
        return api(originalRequest);
      }
    }

    return Promise.reject(error);
  }
);

// ==========================================
// Caching & Parameter Handling Layer
// ==========================================

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
const inFlightRequests = new Map<string, Promise<unknown>>();

/**
 * Generates a deterministic, sorted cache key.
 * Parameter order is normalized (`?page=1&limit=10` === `?limit=10&page=1`),
 * while different parameters produce distinct keys (`page=1` !== `page=2`).
 */
function buildCacheKey(
  endpoint: string,
  config?: CustomRequestConfig
): string {
  const method = (config?.method || "GET").toUpperCase();
  const [path, queryString] = endpoint.split("?");
  const searchParams = new URLSearchParams(queryString || "");

  if (config?.params) {
    if (config.params instanceof URLSearchParams) {
      config.params.forEach((val, key) => searchParams.set(key, val));
    } else {
      Object.entries(config.params).forEach(([key, val]) => {
        if (val !== undefined && val !== null) {
          searchParams.set(key, String(val));
        }
      });
    }
  }

  // Sort query parameters alphabetically for consistent keys
  searchParams.sort();
  const sortedQuery = searchParams.toString();
  const normalizedUrl = sortedQuery ? `${path}?${sortedQuery}` : path;

  let serializedBody = "";
  const payload = config?.data ?? config?.body;
  if (payload) {
    serializedBody =
      typeof payload === "string"
        ? payload
        : JSON.stringify(payload);
  }

  return `${method}:${normalizedUrl}:${serializedBody}`;
}

/**
 * Wraps an API request with an in-memory TTL cache (in minutes) and in-flight deduplication.
 *
 * @param requestFn - Function returning a Promise (e.g. `apiFetch`)
 * @returns A cached request function accepting `cacheMinutes`
 *
 * @example
 * ```ts
 * const fetchCached = wrapFetchWithCache(apiFetch);
 * const user = await fetchCached<User>('/users/me', {}, 5);
 * const projects = await fetchCached('/projects', { params: { page: 1, limit: 10 } }, 10);
 * ```
 */
export function wrapFetchWithCache<
  F extends (endpoint: string, config?: CustomRequestConfig) => Promise<unknown>
>(requestFn: F) {
  return async function cachedRequest<T = unknown>(
    endpoint: string,
    config?: Parameters<F>[1] & { cacheMinutes?: number; forceRefresh?: boolean },
    cacheMinutesParam?: number
  ): Promise<T> {
    const cacheMinutes =
      cacheMinutesParam !== undefined
        ? cacheMinutesParam
        : config?.cacheMinutes ?? 0;

    const forceRefresh = config?.forceRefresh ?? false;

    // Cache options are for this layer only; don't hand them to the request.
    let requestConfig: CustomRequestConfig | undefined;
    if (config) {
      requestConfig = { ...config };
      delete requestConfig.cacheMinutes;
      delete requestConfig.forceRefresh;
    }

    // No caching requested: plain request
    if (cacheMinutes <= 0) {
      const directData = await requestFn(endpoint, requestConfig as Parameters<F>[1]);
      return directData as T;
    }

    const cacheKey = buildCacheKey(endpoint, config);

    if (!forceRefresh) {
      // 1. Return unexpired cached response if available
      const cached = memoryCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return cloneData(cached.data) as T;
      }

      // 2. In-flight request deduplication (share existing pending request)
      const existingInFlight = inFlightRequests.get(cacheKey);
      if (existingInFlight) {
        return cloneData(await existingInFlight) as T;
      }
    }

    // 3. Perform network call and cache the response. A forced refresh also
    // stores its result, so the next normal call sees the fresh data.
    // Assigned below; the body reads it only after its first await.
    let fetchPromise: Promise<unknown> | undefined = undefined;
    fetchPromise = (async () => {
      try {
        const data = await requestFn(endpoint, requestConfig as Parameters<F>[1]);
        // Skip the write when the entry was invalidated (or replaced by a
        // newer request) while this one was in flight: its data may be stale.
        if (inFlightRequests.get(cacheKey) === fetchPromise) {
          memoryCache.set(cacheKey, {
            data,
            expiresAt: Date.now() + cacheMinutes * 60 * 1000,
          });
        }
        return data;
      } finally {
        if (inFlightRequests.get(cacheKey) === fetchPromise) {
          inFlightRequests.delete(cacheKey);
        }
      }
    })();

    inFlightRequests.set(cacheKey, fetchPromise);
    return cloneData(await fetchPromise) as T;
  };
}

/**
 * Each caller gets its own copy, so one caller sorting or editing the result
 * can't change what the cache (and every other caller) sees.
 */
function cloneData<T>(data: T): T {
  return data === undefined || data === null ? data : structuredClone(data);
}

/**
 * Standard fetch helper returning `data` directly (backwards-compatible with previous `apiFetch`).
 */
export async function apiFetch<T = unknown>(
  endpoint: string,
  config: CustomRequestConfig = {}
): Promise<T> {
  const { body, data, ...rest } = config;
  const response = await api.request<T>({
    url: endpoint,
    data: data ?? body,
    ...rest,
  });
  return response.data;
}

/**
 * Pre-wrapped `apiFetch` with in-memory TTL caching.
 */
export const apiFetchWithCache = wrapFetchWithCache(apiFetch);

/**
 * Invalidate one endpoint prefix (screens showing it reload), or, with no
 * prefix, silently drop the whole cache (sign-out: nothing should reload).
 */
export function clearApiCache(endpointPrefix?: string) {
  if (!endpointPrefix) {
    memoryCache.clear();
    inFlightRequests.clear();
    return;
  }
  clearCacheWhere((key) => key.includes(endpointPrefix));
}

/**
 * Drops matching entries. In-flight requests are dropped too, so a request
 * that started before a change can't write its stale answer into the cache.
 * Then tells the screens showing a matching path to reload.
 */
function clearCacheWhere(matches: (key: string) => boolean) {
  for (const store of [memoryCache, inFlightRequests]) {
    for (const key of store.keys()) {
      if (matches(key)) {
        store.delete(key);
      }
    }
  }
  notifyInvalidated(matches);
}

// ==========================================
// Invalidation listeners
// ==========================================

interface InvalidationListener {
  /** Cache keys (as `buildCacheKey` makes them) of the paths it shows. */
  keys: string[];
  onInvalidated: () => void;
}

const invalidationListeners = new Set<InvalidationListener>();
const pendingListeners = new Set<InvalidationListener>();

function notifyInvalidated(matches: (key: string) => boolean) {
  for (const listener of invalidationListeners) {
    if (listener.keys.some(matches)) pendingListeners.add(listener);
  }
  if (pendingListeners.size === 0) return;
  // Batched: several writes in a row reload each screen once.
  queueMicrotask(() => {
    const due = [...pendingListeners];
    pendingListeners.clear();
    due.forEach((listener) => {
      if (invalidationListeners.has(listener)) listener.onInvalidated();
    });
  });
}

/**
 * Calls `onInvalidated` whenever the cached data of one of `paths` (GET
 * endpoints, e.g. `/workspaces/abc/projects`) is invalidated by a write, in
 * this tab or another. Returns the unsubscribe function.
 */
export function onApiCacheInvalidated(
  paths: string[],
  onInvalidated: () => void
): () => void {
  const listener: InvalidationListener = {
    keys: paths.map((path) => buildCacheKey(path)),
    onInvalidated,
  };
  invalidationListeners.add(listener);
  return () => {
    invalidationListeners.delete(listener);
  };
}

/** A workspace's project list (`GET /workspaces/:id/projects`). */
const WORKSPACE_PROJECTS_KEY = /:\/workspaces\/[^/?:]+\/projects[?:]/;

/**
 * Clears what a successful write to `url` may have changed:
 * - `/projects/:id/...`: that project's reads, and the workspace project
 *   lists (they carry each project's summary: round, progress, members).
 * - `/workspaces...`: the workspace list and every workspace's project list.
 * - `/auth/...` (sign-in, sign-out): the whole cache, silently.
 * - anything else (`/users/me`, `/testing/...`): the whole cache.
 */
function invalidateAfterWrite(url: string) {
  const path = url.replace(API_URL, "").split("?")[0];
  const [, root, id] = path.split("/");

  if (root === "projects" && id) {
    clearCacheWhere(
      (key) => key.includes(`/projects/${id}`) || WORKSPACE_PROJECTS_KEY.test(key)
    );
  } else if (root === "workspaces") {
    clearCacheWhere((key) => key.includes(":/workspaces"));
  } else if (root === "auth") {
    clearApiCache();
  } else {
    clearCacheWhere(() => true);
  }
}

/** Cache lifetimes (minutes) for the cached GET endpoints. */
export const CACHE_MINUTES = {
  /** Changes only through this app's own edits, which clear it. */
  stable: 5,
  /** Lists other people can also change (projects, members). */
  shared: 1,
  /** Data a running generation updates in the background (stories). */
  live: 0.25,
} as const;
