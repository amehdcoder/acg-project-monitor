import { describe, it, expect, beforeEach, vi } from "vitest";

// In-memory server table keyed by row id. An upsert on the same id must never
// create a second row — this is what guarantees "exactly once".
const serverRows = new Map<string, any>();
let insertCalls = 0;
let failNextN = 0;

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: "u1" } } } }),
    },
    from: () => ({
      upsert: async (row: any) => {
        insertCalls++;
        if (failNextN > 0) {
          failNextN--;
          return { error: { message: "network flaked" } };
        }
        // Idempotent server behaviour: keyed on id.
        serverRows.set(row.id, row);
        return { error: null };
      },
    }),
  },
}));

// Simple in-memory saved-forms store.
const store = new Map<string, any>();
vi.mock("@/lib/savedForms", () => ({
  listAllSavedEntries: async (status?: string) =>
    [...store.values()].filter((e) => !status || e.status === status),
  setSavedEntryStatus: async (id: string, status: string, patch: any = {}) => {
    const existing = store.get(id);
    if (existing) store.set(id, { ...existing, ...patch, status });
  },
  markSyncState: async (id: string, syncState: string, patch: any = {}) => {
    const existing = store.get(id);
    if (existing)
      store.set(id, {
        ...existing,
        ...patch,
        syncState,
        syncStartedAt: syncState === "syncing" ? new Date().toISOString() : null,
      });
  },
  isBackingOff: (entry: any) =>
    !!entry.nextAttemptAt && new Date(entry.nextAttemptAt).getTime() > Date.now(),
  hasActiveSyncLease: (entry: any) =>
    entry.syncState === "syncing" &&
    !!entry.syncStartedAt &&
    Date.now() - new Date(entry.syncStartedAt).getTime() < 120_000,
}));

vi.mock("@/lib/specialFormBridge", () => ({
  isSpecialBridgeEntry: () => false,
  syncSpecialSavedForm: async () => null,
}));

import { syncFinalizedSavedForms, submissionIdForEntry } from "@/lib/savedFormAutoSync";

const makeEntry = (id: string) => ({
  id,
  userId: "u1",
  formId: "f1",
  formName: "Form",
  formDescription: "",
  projectId: "p1",
  questions: [],
  groups: [],
  geofence: null,
  settings: {},
  responses: { a: 1 },
  gps: null,
  status: "finalized",
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
});

describe("savedFormAutoSync exactly-once", () => {
  beforeEach(() => {
    serverRows.clear();
    store.clear();
    insertCalls = 0;
    failNextN = 0;
    Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
  });

  it("moves a finalized entry to sent exactly once with no duplicate rows", async () => {
    store.set("e1", makeEntry("e1"));
    const res = await syncFinalizedSavedForms(["e1"]);
    expect(res.synced).toBe(1);
    expect(serverRows.size).toBe(1);
    expect(store.get("e1").status).toBe("sent");
  });

  it("notifies an open Ready to send view after selected sending", async () => {
    store.set("e1", makeEntry("e1"));
    const listener = vi.fn();
    window.addEventListener("saved-forms-sync-completed", listener);
    await syncFinalizedSavedForms(["e1"]);
    expect(listener).toHaveBeenCalledTimes(1);
    expect((listener.mock.calls[0]![0] as CustomEvent).detail).toMatchObject({ userId: "u1", synced: 1, failed: 0 });
    window.removeEventListener("saved-forms-sync-completed", listener);
  });

  it("never duplicates when the same batch runs multiple times", async () => {
    store.set("e1", makeEntry("e1"));
    await syncFinalizedSavedForms(["e1"]);
    await syncFinalizedSavedForms(["e1"]);
    await syncFinalizedSavedForms(["e1"]);
    // Entry is already "sent" so it is no longer re-fetched; server has one row.
    expect(serverRows.size).toBe(1);
  });

  it("recovers from a flaky network without creating duplicates", async () => {
    store.set("e1", makeEntry("e1"));
    // First attempt fails mid-flight, entry stays finalized and retries.
    failNextN = 1;
    const first = await syncFinalizedSavedForms(["e1"]);
    expect(first.failed).toBe(1);
    expect(store.get("e1").status).toBe("finalized");
    expect(store.get("e1").syncState).toBe("error");

    // The failed entry waits out its jittered backoff window before retrying.
    const waitUntil = new Date(store.get("e1").nextAttemptAt).getTime();
    vi.setSystemTime(new Date(waitUntil + 1));
    const second = await syncFinalizedSavedForms(["e1"]);
    expect(second.synced).toBe(1);
    // Despite multiple write attempts, the deterministic id keeps it to one row.
    expect(serverRows.size).toBe(1);
    expect(store.get("e1").status).toBe("sent");
  });

  it("uses a stable deterministic submission id per entry", () => {
    const e = makeEntry("abc") as any;
    expect(submissionIdForEntry(e)).toBe("abc");
    e.submissionId = "fixed-id";
    expect(submissionIdForEntry(e)).toBe("fixed-id");
  });
  it("does not send finalized forms without an explicit selection", async () => {
    store.set("e1", makeEntry("e1"));
    expect(await syncFinalizedSavedForms()).toEqual({ synced: 0, failed: 0 });
    expect(insertCalls).toBe(0); expect(store.get("e1").status).toBe("finalized");
  });
  it("sends only selected forms for the authenticated account", async () => {
    store.set("e1", makeEntry("e1")); store.set("e2", makeEntry("e2"));
    store.set("other", { ...makeEntry("other"), userId: "u2" });
    expect(await syncFinalizedSavedForms(["e1", "other"])).toEqual({ synced: 1, failed: 0 });
    expect(Array.from(serverRows.keys())).toEqual(["e1"]);
    expect(store.get("e2").status).toBe("finalized"); expect(store.get("other").status).toBe("finalized");
  });
});
