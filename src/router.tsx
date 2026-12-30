import { QueryClient, QueryCache, keepPreviousData } from "@tanstack/react-query";
import { toast as sonnerToast } from "sonner";
import { isTransientBackendError, describeBackendError } from "@/lib/safeData";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

// Browser start-up: offline queues, error capture, stale-file recovery and saved sign-in clean-up.
// The framework owns the browser entry file, so the start-up code is loaded from here, in the browser only
// (it touches window at load and must never be evaluated on the server).
if (!import.meta.env.SSR) void import("./clientBoot");

// Hardened QueryClient settings ported from App.tsx: exponential backoff, sane caching,
// offline-tolerant, last-good data kept on screen during refetches.
const transientToastCache = new Map<string, number>();
function toastTransient(key: string, error: unknown) {
  const now = Date.now();
  const last = transientToastCache.get(key) ?? 0;
  if (now - last < 8000) return; // dedupe bursts
  transientToastCache.set(key, now);
  sonnerToast.error(describeBackendError(error));
}

export const getRouter = () => {
  // One client per request: a module-level QueryClient leaks cached data between SSR requests.
  const queryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (isTransientBackendError(error)) {
          const key = Array.isArray(query.queryKey)
            ? String(query.queryKey[0] ?? "query")
            : "query";
          toastTransient(key, error);
        }
      },
    }),
    defaultOptions: {
      queries: {
        retry: (failureCount, error: any) => {
          // Don't retry auth / permission / not-found — they won't get better
          const status = error?.status ?? error?.statusCode;
          if (status && [400, 401, 403, 404, 422].includes(status)) return false;
          // Transient overloads (429/504/503/502) — retry more aggressively
          if (isTransientBackendError(error)) return failureCount < 4;
          return failureCount < 3;
        },
        retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 15000),
        staleTime: 60_000,
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: false,
        refetchOnReconnect: "always",
        refetchOnMount: false,
        networkMode: "offlineFirst",
        // Keep last-good data on the screen during refetches / transient errors
        // so components rendering arrays never see `undefined` mid-refresh.
        placeholderData: keepPreviousData,
      },
      mutations: {
        retry: (failureCount, error: any) => {
          const status = error?.status ?? error?.statusCode;
          if (status && [400, 401, 403, 404, 409, 422].includes(status)) return false;
          return failureCount < 2;
        },
        retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 10000),
        networkMode: "offlineFirst",
      },
    },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    // Lets Query own freshness; set caching defaults on the QueryClient, not the router.
    defaultPreloadStaleTime: 0,
  });

  return router;
};
