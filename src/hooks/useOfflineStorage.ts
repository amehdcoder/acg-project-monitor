import { BACKEND_PUBLISHABLE_KEY, BACKEND_URL } from "@/integrations/backendConfig";
import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { sealRecord, unsealRecord, unsealAll } from "@/lib/deviceCrypto";
import { runMasterDataDeltaSync } from "@/lib/deltaSync";

const DB_NAME = "acg_monitor_offline";
const DB_VERSION = 4;
const STORE_NAME = "pending_submissions";
const CONFLICT_STORE = "edit_conflicts";

export interface PendingSubmission {
  id: string;
  form_id: string;
  user_id: string;
  form_name?: string | null | undefined;
  respondent_name?: string | null | undefined;
  data: Record<string, any>;
  location: { lat: number; lng: number } | null;
  within_geofence: boolean | null;
  submission_type: string;
  created_at: string;
  retryCount: number;
  /**
   * When true this queued row is an EDIT of an existing server submission,
   * not a brand-new capture. Edits are synced with a conflict-safe rule
   * (see doSync) instead of a blind insert.
   */
  is_edit?: boolean | undefined;
  /**
   * On-device moment the change was made. Used as the last-write-wins clock
   * so an offline edit never overwrites a NEWER server record.
   */
  client_updated_at?: string | undefined;
  /**
   * Idempotency contract (see src/lib/syncContract.ts). submission_uuid is the
   * durable identity across every retransmit; client_submitted_at is the
   * on-device capture clock. Both are stamped at capture and never change.
   */
  submission_uuid?: string | undefined;
  client_submitted_at?: string | undefined;
}

/** Recorded when an offline edit is rejected because the server was newer. */
export interface EditConflict {
  id: string;               // conflict record id
  submission_id: string;    // the form_submissions row
  form_id: string;
  user_id: string;
  offline_data: Record<string, any>;
  server_data: Record<string, any>;
  offline_updated_at: string;
  server_updated_at: string;
  detected_at: string;
}



// Initialize IndexedDB
const initDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("form_id", "form_id", { unique: false });
        store.createIndex("created_at", "created_at", { unique: false });
      }
      // Keep offline_forms store in sync
      if (!db.objectStoreNames.contains("offline_forms")) {
        const formStore = db.createObjectStore("offline_forms", { keyPath: "id" });
        formStore.createIndex("project_id", "project_id", { unique: false });
        formStore.createIndex("downloaded_at", "downloaded_at", { unique: false });
      }
      // NEW: Drafts store for auto-save functionality
      if (!db.objectStoreNames.contains("autosave_drafts")) {
        const draftStore = db.createObjectStore("autosave_drafts", { keyPath: "id" });
        draftStore.createIndex("form_id", "form_id", { unique: false });
        draftStore.createIndex("updated_at", "updated_at", { unique: false });
      }
      // NEW (v3): Conflict log for offline edits that lost to newer server data.
      if (!db.objectStoreNames.contains(CONFLICT_STORE)) {
        const conflictStore = db.createObjectStore(CONFLICT_STORE, { keyPath: "id" });
        conflictStore.createIndex("submission_id", "submission_id", { unique: false });
        conflictStore.createIndex("detected_at", "detected_at", { unique: false });
      }

    };

  });
};

// Add a submission to offline storage
const SUBMISSION_PLAIN_FIELDS = ["id", "form_id", "created_at"];

const addToOfflineStorage = async (submission: PendingSubmission): Promise<void> => {
  const db = await initDB();
  const sealed = await sealRecord(submission, SUBMISSION_PLAIN_FIELDS);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const request = store.put(sealed);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve();
  });
};

// Get all pending submissions (transparently decrypted)
const getPendingSubmissions = async (): Promise<PendingSubmission[]> => {
  const db = await initDB();
  const rows: any[] = await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll();

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
  return unsealAll<PendingSubmission>(rows);
};

// Remove a submission from offline storage
const removeFromOfflineStorage = async (id: string): Promise<void> => {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const request = store.delete(id);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve();
  });
};

// Update retry count (re-seals the record)
const updateRetryCount = async (id: string, retryCount: number): Promise<void> => {
  const db = await initDB();
  const existing: any = await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const getRequest = tx.objectStore(STORE_NAME).get(id);
    getRequest.onsuccess = () => resolve(getRequest.result);
    getRequest.onerror = () => reject(getRequest.error);
  });
  if (!existing) return;
  const submission = await unsealRecord<PendingSubmission>(existing);
  submission.retryCount = retryCount;
  const sealed = await sealRecord(submission, SUBMISSION_PLAIN_FIELDS);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const putReq = tx.objectStore(STORE_NAME).put(sealed);
    putReq.onsuccess = () => resolve();
    putReq.onerror = () => reject(putReq.error);
  });
};

// --- Conflict log helpers (offline edits that lost to newer server data) ---
const CONFLICT_PLAIN_FIELDS = ["id", "submission_id", "form_id", "detected_at"];

const recordEditConflict = async (conflict: EditConflict): Promise<void> => {
  const db = await initDB();
  const sealed = await sealRecord(conflict as any, CONFLICT_PLAIN_FIELDS);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CONFLICT_STORE, "readwrite");
    const req = tx.objectStore(CONFLICT_STORE).put(sealed);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
};

const getEditConflicts = async (): Promise<EditConflict[]> => {
  const db = await initDB();
  const rows: any[] = await new Promise((resolve, reject) => {
    const tx = db.transaction(CONFLICT_STORE, "readonly");
    const req = tx.objectStore(CONFLICT_STORE).getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return unsealAll<EditConflict>(rows);
};

const clearEditConflict = async (id: string): Promise<void> => {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CONFLICT_STORE, "readwrite");
    const req = tx.objectStore(CONFLICT_STORE).delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
};

/**
 * Conflict-safe write of a single offline EDIT.
 *
 * Rule — LAST-WRITE-WINS BY CAPTURE TIME:
 *  • We compare the moment the change was made on-device (client_updated_at)
 *    with the server row's updated_at.
 *  • If the offline edit is newer, it is applied (merged field-by-field so
 *    fields the user did not touch keep the freshest server value).
 *  • If the server row is newer, the server data is authoritative — the edit
 *    is NOT applied. Instead the conflict is logged locally for review so no
 *    newer server data is ever silently overwritten.
 *
 * Returns "applied" | "conflict" | "missing".
 */
const syncEditWithConflictRule = async (
  s: PendingSubmission,
): Promise<"applied" | "conflict" | "missing"> => {
  const clientTs = s.client_updated_at || s.created_at;

  const { data: serverRow, error: fetchErr } = await supabase
    .from("form_submissions")
    .select("id, data, updated_at, synced_at, submitted_at")
    .eq("id", s.id)
    .maybeSingle();

  if (fetchErr) throw fetchErr;

  // The row does not exist on the server yet → treat the edit as a fresh insert.
  if (!serverRow) return "missing";

  const serverTs =
    serverRow.updated_at || serverRow.synced_at || serverRow.submitted_at || "";

  // Server has a strictly newer version → do NOT overwrite. Log the conflict.
  if (serverTs && new Date(serverTs).getTime() > new Date(clientTs).getTime()) {
    await recordEditConflict({
      id: `conflict_${s.id}_${Date.now()}`,
      submission_id: s.id,
      form_id: s.form_id,
      user_id: s.user_id,
      offline_data: s.data,
      server_data: (serverRow.data as Record<string, any>) || {},
      offline_updated_at: clientTs,
      server_updated_at: serverTs,
      detected_at: new Date().toISOString(),
    });
    return "conflict";
  }

  // Offline edit is newer (or server has no timestamp) → merge & apply.
  // Field-by-field merge keeps any server field the user never touched.
  const merged = { ...(serverRow.data as Record<string, any> || {}), ...s.data };
  const { error: updErr } = await supabase
    .from("form_submissions")
    .update({
      data: merged,
      location: s.location,
      within_geofence: s.within_geofence,
      updated_at: new Date().toISOString(),
      synced_at: new Date().toISOString(),
    })
    .eq("id", s.id);

  if (updErr) throw updErr;
  return "applied";
};



export const useOfflineStorage = () => {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [pendingCount, setPendingCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const isSyncingRef = useRef(false);

  const updatePendingCount = useCallback(async () => {
    try {
      const pending = await getPendingSubmissions();
      setPendingCount(pending.length);
    } catch (error) {
      console.error("Error getting pending count:", error);
    }
  }, []);

  // Robust connectivity check using a real network request
  const checkConnectivity = useCallback(async (): Promise<boolean> => {
    if (!navigator.onLine) return false;
    try {
      // Use a tiny HEAD request to confirm real internet access
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const response = await fetch(`${BACKEND_URL}/rest/v1/`, {
        method: "HEAD",
        signal: controller.signal,
        headers: {
          apikey: BACKEND_PUBLISHABLE_KEY,
        },
      });
      clearTimeout(timeout);
      return response.ok || response.status === 401 || response.status === 406;
    } catch {
      return false;
    }
  }, []);

  // Core sync logic extracted to avoid stale closures
  const doSync = useCallback(async (selectedIds: string[] = []): Promise<{ synced: number; failed: number }> => {
    if (!selectedIds.length) return { synced: 0, failed: 0 };
    // Double-check with a real connectivity test
    const reallyOnline = await checkConnectivity();
    if (!reallyOnline) {
      setIsOnline(false);
      return { synced: 0, failed: 0 };
    }

    setIsOnline(true);

    if (isSyncingRef.current) {
      return { synced: 0, failed: 0 };
    }

    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session?.user) {
      return { synced: 0, failed: 0 };
    }

    isSyncingRef.current = true;
    setIsSyncing(true);
    let synced = 0;
    let failed = 0;

    try {
      const pending = (await getPendingSubmissions()).filter(row => selectedIds.includes(row.id) && row.user_id === sessionData.session?.user.id);
      console.log(`Starting sync of ${pending.length} pending submissions...`);

      if (pending.length === 0) {
        return { synced: 0, failed: 0 };
      }

      // ---- Scalable batched drain ----
      // Previously each row cost two network round-trips (a duplicate-check
      // SELECT + an INSERT), processed strictly sequentially. On a device with
      // thousands of queued field visits that drains far too slowly. We now
      // upsert in chunks (one request per chunk, duplicates ignored server-side
      // via the id primary key) and only fall back to per-row inserts when a
      // chunk fails — so a single bad row never blocks the rest and nothing is
      // ever lost.
      const CHUNK = 200;
      const toRow = (s: PendingSubmission) => ({
        id: s.id,
        form_id: s.form_id,
        user_id: s.user_id,
        data: s.data,
        location: s.location,
        within_geofence: s.within_geofence,
        submission_type: s.submission_type || "regular",
        status: "sent",
        submitted_at: s.created_at,
        synced_at: new Date().toISOString(),
        // Idempotency contract: stable UUID + immutable on-device capture time.
        submission_uuid: s.submission_uuid || s.id,
        client_submitted_at: s.client_submitted_at || s.created_at,
      });
      const touchedFormIds = new Set<string>();
      let conflicts = 0;

      // ---- Conflict-safe drain of offline EDITS first ----
      // Edits are applied with the last-write-wins rule so they never clobber a
      // newer server record. A "missing" edit (row not on server) is demoted to
      // a normal insert below.
      const edits = pending.filter((s) => s.is_edit);
      const inserts: PendingSubmission[] = pending.filter((s) => !s.is_edit);

      for (const edit of edits) {
        if (!navigator.onLine) break;
        try {
          const outcome = await syncEditWithConflictRule(edit);
          if (outcome === "missing") {
            // Not on server yet — send it through the insert path instead.
            inserts.push({ ...edit, is_edit: false });
            continue;
          }
          await removeFromOfflineStorage(edit.id);
          touchedFormIds.add(edit.form_id);
          if (outcome === "applied") synced++;
          else conflicts++;
        } catch (editErr: any) {
          console.error("Error syncing offline edit:", edit.id, editErr);
          await updateRetryCount(edit.id, edit.retryCount + 1);
          failed++;
        }
      }


      for (let i = 0; i < inserts.length; i += CHUNK) {
        if (!navigator.onLine) break;
        const slice = inserts.slice(i, i + CHUNK);
        const { error } = await supabase
          .from("form_submissions")
          .upsert(slice.map(toRow), { onConflict: "id", ignoreDuplicates: true });

        if (!error) {
          // Whole chunk landed (or duplicates were ignored) — clear locally.
          await Promise.all(slice.map((s) => removeFromOfflineStorage(s.id)));
          slice.forEach((s) => touchedFormIds.add(s.form_id));
          synced += slice.length;
          continue;
        }

        // Chunk failed — fall back to per-row so one offender can't block peers.
        for (const submission of slice) {
          if (!navigator.onLine) break;
          try {
            const { error: rowErr } = await supabase
              .from("form_submissions")
              .upsert(toRow(submission), { onConflict: "id", ignoreDuplicates: true });
            if (rowErr && rowErr.code !== "23505") throw rowErr;
            await removeFromOfflineStorage(submission.id);
            touchedFormIds.add(submission.form_id);
            synced++;
          } catch (rowError: any) {
            console.error("Error syncing submission:", submission.id, rowError);
            // Never delete failed field submissions automatically. A persistent
            // server/RLS/network problem must keep retrying until it succeeds or
            // an admin intentionally repairs it; dropping after N attempts caused
            // real field visits to disappear from dashboards.
            await updateRetryCount(submission.id, submission.retryCount + 1);
            failed++;
          }
        }
      }

      // Touch last_used_at once per distinct form instead of once per row.
      if (touchedFormIds.size > 0) {
        await supabase
          .from("forms")
          .update({ last_used_at: new Date().toISOString() })
          .in("id", Array.from(touchedFormIds));
      }

      // Update pending count after sync
      const remainingPending = await getPendingSubmissions();
      setPendingCount(remainingPending.length);

      if (synced > 0) {
        toast({
          title: "Sync Complete",
          description: `Successfully synced ${synced} submission${synced > 1 ? "s" : ""}.`,
        });
      }

      if (conflicts > 0) {
        toast({
          title: "Edit Conflicts Kept Safe",
          description: `${conflicts} offline edit${conflicts > 1 ? "s were" : " was"} not applied because the server had newer data. Review them under conflicts.`,
        });
      }

      if (failed > 0) {
        toast({
          title: "Some Submissions Failed",
          description: `${failed} submission${failed > 1 ? "s" : ""} failed to sync and will be retried.`,
          variant: "destructive",
        });
      }

      return { synced, failed };
    } catch (error) {
      console.error("Error during sync:", error);
      toast({
        title: "Sync Error",
        description: "An error occurred during sync. Please try again.",
        variant: "destructive",
      });
      return { synced, failed };
    } finally {
      isSyncingRef.current = false;
      setIsSyncing(false);
    }
  }, [checkConnectivity]);

  // Attempt sync if there are pending items
  const trySyncIfNeeded = useCallback(async () => {
    const pending = await getPendingSubmissions();
    setPendingCount(pending.length);
    if (pending.length > 0 && !isSyncingRef.current) {
      doSync();
    }
  }, [doSync]);

  // Monitor online/offline status with navigator events
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      toast({
        title: "Back Online",
        description: "Connection restored. Select forms in Ready to send when you want to send.",
      });
      // Delay slightly to allow network to stabilize, then sync submissions
      // and pull any master-data changes since the last sync.
      setTimeout(() => {
        trySyncIfNeeded();
        void runMasterDataDeltaSync();
      }, 2000);
    };

    const handleOffline = () => {
      setIsOnline(false);
      toast({
        title: "You're Offline",
        description: "Completed forms stay in Ready to send until you choose to send them.",
        variant: "destructive",
      });
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    // Check pending count on mount
    updatePendingCount();

    // Opportunistic delta sync of master data on boot (only runs when online;
    // downloads only rows changed since the last watermark).
    if (navigator.onLine) void runMasterDataDeltaSync();

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [trySyncIfNeeded, updatePendingCount]);

  // Network Information API: detect mobile data / wifi changes
  useEffect(() => {
    const connection = (navigator as any).connection || (navigator as any).mozConnection || (navigator as any).webkitConnection;
    if (!connection) return;

    const handleConnectionChange = () => {
      console.log("Network connection changed:", connection.type, connection.effectiveType);
      // When connection type changes (e.g., mobile data turned on), try syncing
      if (navigator.onLine) {
        setIsOnline(true);
        setTimeout(() => trySyncIfNeeded(), 2000);
      }
    };

    connection.addEventListener("change", handleConnectionChange);
    return () => connection.removeEventListener("change", handleConnectionChange);
  }, [trySyncIfNeeded]);

  // Visibility change: sync when app comes to foreground
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        trySyncIfNeeded();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [trySyncIfNeeded]);

  // Periodic sync check - every 30 seconds when online
  useEffect(() => {
    if (!isOnline) return;

    const interval = setInterval(() => {
      trySyncIfNeeded();
    }, 15000);

    return () => clearInterval(interval);
  }, [isOnline, trySyncIfNeeded]);

  // Save submission (either to Supabase or offline storage)
  const saveSubmission = useCallback(
    async (
      formId: string,
      userId: string,
      data: Record<string, any>,
      location: { lat: number; lng: number } | null = null,
      withinGeofence: boolean | null = null,
      submissionType: string = "regular"
    ): Promise<{ success: boolean; offline: boolean; id: string }> => {
      const submissionId = crypto.randomUUID();
      const capturedAt = new Date().toISOString();

      const submission: PendingSubmission = {
        id: submissionId,
        form_id: formId,
        user_id: userId,
        form_name: (data?.["form_metadata"] as any)?.form_name || null,
        respondent_name: (data?.["form_metadata"] as any)?.respondent_name || null,
        data,
        location,
        within_geofence: withinGeofence,
        submission_type: submissionType,
        created_at: capturedAt,
        retryCount: 0,
        // Idempotency contract stamped at capture — durable across retransmits.
        submission_uuid: submissionId,
        client_submitted_at: capturedAt,
      };


      const currentlyOnline = navigator.onLine;

      if (currentlyOnline) {
        try {
          const { data: result, error } = await supabase
            .from("form_submissions")
            .insert({
              id: submissionId,
              form_id: formId,
              user_id: userId,
              data,
              location,
              within_geofence: withinGeofence,
              status: "sent",
              submitted_at: capturedAt,
              synced_at: new Date().toISOString(),
              submission_type: submissionType,
              submission_uuid: submissionId,
              client_submitted_at: capturedAt,
            })
            .select()
            .single();

          if (error) throw error;

          await supabase
            .from("forms")
            .update({ last_used_at: new Date().toISOString() })
            .eq("id", formId);

          // Fire-and-forget: trigger automated data quality check
          supabase.functions.invoke("auto-data-quality", { body: { trigger: "submission", formId } }).catch(() => {});

          return { success: true, offline: false, id: result.id };
        } catch (error: any) {
          if (error.code === "42501" || error.message?.includes("policy")) {
            toast({
              title: "Permission Error",
              description: "You don't have permission to submit this form.",
              variant: "destructive",
            });
            return { success: false, offline: false, id: submissionId };
          }

          // Fall back to offline storage
          await addToOfflineStorage(submission);
          await updatePendingCount();

          toast({
            title: "Saved Offline",
            description: "Connection issue. Saved locally and will sync when online.",
          });

          return { success: true, offline: true, id: submissionId };
        }
      } else {
        // Save to offline storage
        console.log("Device offline, saving to IndexedDB:", submissionId);
        await addToOfflineStorage(submission);
        await updatePendingCount();
        return { success: true, offline: true, id: submissionId };
      }
    },
    [updatePendingCount]
  );

  /**
   * Conflict-safe edit of an existing submission.
   *
   * When online it applies the last-write-wins rule immediately (never
   * overwriting a newer server row). When offline it queues an EDIT record
   * that the sync engine resolves with the same rule.
   */
  const saveEdit = useCallback(
    async (
      submissionId: string,
      formId: string,
      userId: string,
      data: Record<string, any>,
      location: { lat: number; lng: number } | null = null,
      withinGeofence: boolean | null = null,
    ): Promise<{ success: boolean; offline: boolean; conflict: boolean; id: string }> => {
      const clientUpdatedAt = new Date().toISOString();
      const editRecord: PendingSubmission = {
        id: submissionId,
        form_id: formId,
        user_id: userId,
        data,
        location,
        within_geofence: withinGeofence,
        submission_type: "regular",
        created_at: clientUpdatedAt,
        retryCount: 0,
        is_edit: true,
        client_updated_at: clientUpdatedAt,
      };

      if (navigator.onLine) {
        try {
          const outcome = await syncEditWithConflictRule(editRecord);
          if (outcome === "missing") {
            // Row not on server — insert it fresh so nothing is lost.
            await supabase.from("form_submissions").insert({
              id: submissionId,
              form_id: formId,
              user_id: userId,
              data,
              location,
              within_geofence: withinGeofence,
              status: "sent",
              submitted_at: clientUpdatedAt,
              synced_at: clientUpdatedAt,
              submission_type: "regular",
            });
            return { success: true, offline: false, conflict: false, id: submissionId };
          }
          if (outcome === "conflict") {
            toast({
              title: "Edit Conflict",
              description: "The server has a newer version. Your change was saved for review instead of overwriting it.",
            });
            await updatePendingCount();
            return { success: true, offline: false, conflict: true, id: submissionId };
          }
          return { success: true, offline: false, conflict: false, id: submissionId };
        } catch {
          await addToOfflineStorage(editRecord);
          await updatePendingCount();
          return { success: true, offline: true, conflict: false, id: submissionId };
        }
      }

      await addToOfflineStorage(editRecord);
      await updatePendingCount();
      return { success: true, offline: true, conflict: false, id: submissionId };
    },
    [updatePendingCount],
  );



  // Public sync function wrapping doSync
  const syncPendingSubmissions = useCallback(async (selectedIds: string[] = []) => {
    if (!navigator.onLine) {
      toast({
        title: "You're Offline",
        description: "Please connect to the internet to sync.",
        variant: "destructive",
      });
      return { synced: 0, failed: 0 };
    }
    return doSync(selectedIds);
  }, [doSync]);

  const getPending = useCallback(async () => {
    return getPendingSubmissions();
  }, []);

  const clearPending = useCallback(async () => {
    const db = await initDB();
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const request = store.clear();

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        setPendingCount(0);
        resolve();
      };
    });
  }, []);

  // --- Draft Management (encrypted at rest) ---
  const saveDraft = useCallback(async (formId: string, userId: string, data: Record<string, any>) => {
    const db = await initDB();
    const id = `draft_${formId}_${userId}`;
    const sealed = await sealRecord(
      { id, form_id: formId, user_id: userId, data, updated_at: new Date().toISOString() },
      ["id", "form_id", "updated_at"],
    );
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction("autosave_drafts", "readwrite");
      const store = tx.objectStore("autosave_drafts");
      const request = store.put(sealed);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve();
    });
  }, []);

  const getDraft = useCallback(async (formId: string, userId: string): Promise<Record<string, any> | null> => {
    const db = await initDB();
    const id = `draft_${formId}_${userId}`;
    const row: any = await new Promise((resolve, reject) => {
      const tx = db.transaction("autosave_drafts", "readonly");
      const request = tx.objectStore("autosave_drafts").get(id);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    if (!row) return null;
    const unsealed = await unsealRecord<{ data?: Record<string, any> | undefined }>(row);
    return unsealed?.data || null;
  }, []);

  const clearDraft = useCallback(async (formId: string, userId: string) => {
    const db = await initDB();
    const id = `draft_${formId}_${userId}`;
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction("autosave_drafts", "readwrite");
      const store = tx.objectStore("autosave_drafts");
      const request = store.delete(id);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve();
    });
  }, []);

  return {
    isOnline,
    pendingCount,
    isSyncing,
    saveSubmission,
    saveEdit,
    syncPendingSubmissions,
    getPending,
    clearPending,
    updatePendingCount,
    // Conflict-safe offline edits
    getEditConflicts,
    clearEditConflict,
    // Drafts
    saveDraft,
    getDraft,
    clearDraft,
  };
};


export default useOfflineStorage;
