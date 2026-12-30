/**
 * The one place the browser learns which backend it talks to.
 *
 * The published build is not given the VITE_SUPABASE_* values, so nothing may read
 * them directly: an address or key that is missing or belongs to another backend
 * makes every sign-in fail with "Invalid API key". A build that supplies its own
 * complete, matching set (self-hosting) still wins.
 */
const BUILT_IN = {
  url: "https://xcewvdoywubzdhzepchg.supabase.co",
  key: "sb_publishable_kjwYSs-MAeH6JMaqngAodw_hpt-D-P5",
} as const;

const clean = (value: unknown): string => (typeof value === "string" ? value.trim().replace(/\/+$/, "") : "");

/** The project a backend address belongs to, or "" when it is not a hosted address. */
export function refOfUrl(url: string): string {
  try {
    const host = new URL(url).hostname;
    return host.endsWith(".supabase.co") ? (host.split(".")[0] ?? "") : "";
  } catch {
    return "";
  }
}

/** The project an older-style key was issued for, or "" for keys that do not say. */
export function refOfKey(key: string): string {
  const part = key.split(".")[1];
  if (!key.startsWith("eyJ") || !part) return "";
  try {
    const json = atob(part.replace(/-/g, "+").replace(/_/g, "/"));
    const ref = (JSON.parse(json) as { ref?: unknown }).ref;
    return typeof ref === "string" ? ref : "";
  } catch {
    return "";
  }
}

/** Supplied values are used only as a complete pair whose key was issued for that address. */
export function resolveBackend(suppliedUrl: unknown, suppliedKey: unknown): { url: string; key: string } {
  const url = clean(suppliedUrl);
  const key = clean(suppliedKey);
  if (!url || !key || !/^https?:\/\//.test(url)) return { ...BUILT_IN };
  const keyRef = refOfKey(key);
  if (keyRef && refOfUrl(url) && keyRef !== refOfUrl(url)) return { ...BUILT_IN };
  return { url, key };
}

const resolved = resolveBackend(
  import.meta.env["VITE_SUPABASE_URL"],
  import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"],
);

export const BACKEND_URL: string = resolved.url;
export const BACKEND_PUBLISHABLE_KEY: string = resolved.key;
export const BACKEND_PROJECT_REF: string = refOfUrl(resolved.url);
export const BACKEND_FUNCTIONS_URL = `${BACKEND_URL}/functions/v1`;
