// Offline-first persistence for Eye Health daily reports.
//  • Signed-in users: offlineMutate (direct when online, queued on the device otherwise).
//  • Account-free devices: saved-form queue drained by project-collect (kind "eye_daily").
import { supabase } from "@/integrations/supabase/client";
import { cachedRead, cachePatchRows, cacheGet, cacheSet, cacheGetForUser, cacheSetForUser } from "@/lib/programmeModule/offlineReadCache";
import { offlineMutate, type OpPayload } from "@/lib/programmeModule/offlineWrite";
import { saveSavedEntry, listAllSavedEntries } from "@/lib/savedForms";
import { syncDeviceRecords } from "@/lib/deviceSync";
import type { EyeAttachment, EyePatientRow, EyeReportRow } from "./definition";
import { EYE_REPORT_LIST_COLUMNS } from "./incrementalData";

const db = supabase as unknown as { from: (t: string) => any; rpc: (f: string, a: any) => any }; // eslint-disable-line @typescript-eslint/no-explicit-any
export const cacheKey = (projectId: string) => `eye-reports:${projectId}`;
export const patientCacheKey = (projectId: string) => `eye-patients-v2:${projectId}`;

async function readAll<T>(table: string, projectId: string, columns = "*") {
  const rows: T[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.from(table).select(columns).eq("project_id", projectId)
      .order("report_date", { ascending: false }).order("id").range(offset, offset + 999);
    if (error) return { data: null, error };
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) return { data: rows, error: null };
  }
}

export async function loadReports(projectId: string): Promise<{ rows: EyeReportRow[]; fromCache: boolean; unavailable: boolean }> {
  const { data, fromCache } = await cachedRead<EyeReportRow[]>(cacheKey(projectId), () => readAll<EyeReportRow>("eye_daily_reports", projectId, EYE_REPORT_LIST_COLUMNS), 30_000);
  return { rows: data ?? [], fromCache, unavailable: data === null };
}

/** Source-document photos are excluded from list reads; fetch them only when a report is opened for editing. */
export async function loadReportAttachments(reportId: string): Promise<EyeAttachment[]> {
  const { data, error } = await db.from("eye_daily_reports").select("attachments").eq("id", reportId).maybeSingle().abortSignal(AbortSignal.timeout(60_000));
  if (error) throw new Error("Source documents could not be loaded. Reconnect and try again.");
  return Array.isArray(data?.attachments) ? data.attachments : [];
}

export type ReportPayload = Omit<EyeReportRow, "id" | "created_by" | "device_id" | "collector_label"> & { id?: string | undefined };

async function patchEyeCache(key: string, id: string, values: Record<string, unknown> | null) {
  if (await cacheGet(key) === null) await cacheSet(key, []);
  await cachePatchRows(key, id, values, !!values);
}

/** One retryable envelope: stable parent/patient IDs, inserts before removals. */
export async function saveReportWithPatients(payload: ReportPayload, rows: PatientPayload[], userId: string, editing: boolean) {
  const id = payload.id || crypto.randomUUID();
  const values = { ...payload, id, ...(editing ? {} : { created_by: userId }) };
  const patients = rows.map((p) => ({ ...p, id: p.id || crypto.randomUUID(), report_id: id, created_by: userId }));
  const prior = editing ? (await loadPatients(payload.project_id)).rows.filter((p) => p.report_id === id && !patients.some((n) => n.id === p.id)) : [];
  const operations: OpPayload[] = [
    editing ? { table: "eye_daily_reports", action: "update", id, values } : { table: "eye_daily_reports", action: "upsert", values },
    ...patients.map((p): OpPayload => ({ table: "eye_daily_patients", action: "upsert", values: p })),
    ...prior.map((p): OpPayload => ({ table: "eye_daily_patients", action: "delete", id: p.id })),
  ];
  const result = await offlineMutate({ table: "eye_daily_reports", action: "batch", operations, userId });
  await patchEyeCache(cacheKey(payload.project_id), id, values);
  for (const p of patients) await patchEyeCache(patientCacheKey(payload.project_id), p.id, p);
  for (const p of prior) await patchEyeCache(patientCacheKey(payload.project_id), p.id, null);
  window.dispatchEvent(new Event("eye-report-saved"));
  return { id, queued: result.queued };
}

export async function saveReport(payload: ReportPayload, userId: string, editing: boolean): Promise<{ id: string; queued: boolean }> {
  const id = payload.id || crypto.randomUUID();
  const values = { ...payload, id, ...(editing ? {} : { created_by: userId }) };
  const res = editing
    ? await offlineMutate({ table: "eye_daily_reports", action: "update", id, values: { ...payload, id: undefined } as any, userId })
    : await offlineMutate({ table: "eye_daily_reports", action: "insert", values, userId });
  await patchEyeCache(cacheKey(payload.project_id), id, { ...values, created_by: userId });
  window.dispatchEvent(new Event("eye-report-saved"));
  return { id, queued: res.queued };
}

export async function deleteReport(projectId: string, id: string) {
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) throw new Error("Sign in before deleting a report.");
  // The server cascades linked screenings; the queue overlay mirrors this offline.
  await offlineMutate({ table: "eye_daily_reports", action: "delete", id, userId });
  const [reports, patients] = await Promise.all([
    cacheGetForUser<EyeReportRow[]>(userId, cacheKey(projectId)),
    cacheGetForUser<EyePatientRow[]>(userId, patientCacheKey(projectId)),
  ]);
  await Promise.all([
    reports === null ? Promise.resolve() : cacheSetForUser(userId, cacheKey(projectId), reports.filter(r => r.id !== id)),
    patients === null ? Promise.resolve() : cacheSetForUser(userId, patientCacheKey(projectId), patients.filter(p => p.report_id !== id)),
  ]);
  window.dispatchEvent(new Event("eye-report-saved"));
}

/** Account-free: store the finished report in the device queue and try to send it. */
export async function saveDeviceReport(payload: ReportPayload, device: { deviceId: string; projectId: string; label: string }) {
  const id = payload.id || crypto.randomUUID();
  const now = new Date().toISOString();
  await saveSavedEntry({
    id, userId: `device:${device.deviceId}`, formId: "eye_daily", formName: "Eye Health Daily Report",
    displayName: `${payload.facility_name} · ${payload.report_date}`, formDescription: "", projectId: device.projectId,
    questions: [], groups: [], geofence: null, settings: { kind: "eye_daily" }, responses: payload as any, gps: null,
    submissionData: { ...payload, prepared_by: payload.prepared_by || device.label } as any, status: "finalized",
    createdAt: now, updatedAt: now, finalizedAt: now, submissionId: id, offline: !navigator.onLine, deviceId: device.deviceId,
  } as any);
  if (navigator.onLine) void syncDeviceRecords().catch(() => undefined);
  return id;
}

export async function listDeviceReports(deviceId: string, projectId: string): Promise<EyeReportRow[]> {
  const lists = await Promise.all([listAllSavedEntries("finalized"), listAllSavedEntries("sent")]);
  return lists.flat()
    .filter((e) => e.settings?.["kind"] === "eye_daily" && e.userId === `device:${deviceId}` && e.projectId === projectId)
    .map((e) => ({ ...(e.submissionData as any), id: e.id, _status: e.status } as EyeReportRow));
}

// ── Per-patient WG-SS screenings ────────────────────────────────────────────

export async function loadPatients(projectId: string): Promise<{ rows: EyePatientRow[]; fromCache: boolean; unavailable: boolean }> {
  const { data, fromCache } = await cachedRead<EyePatientRow[]>(patientCacheKey(projectId), () => readAll<EyePatientRow>("eye_daily_patients", projectId), 30_000);
  return { rows: data ?? [], fromCache, unavailable: data === null };
}

export type PatientPayload = Omit<EyePatientRow, "id" | "created_by" | "device_id" | "collector_label" | "created_at" | "updated_at"> & { id?: string | undefined };

/**
 * Saves the screenings for one facility day. When `replaceReportId` is given the
 * day's previous rows are replaced so editing a report never duplicates patients.
 * `removeIds` deletes standalone screenings that were absorbed into the report,
 * so a pre-filled patient never exists both standalone and linked.
 */
export async function savePatients(rows: PatientPayload[], userId: string, replaceReportId?: string | null, removeIds?: string[], scopeProjectId?: string): Promise<{ queued: boolean }> {
  let queued = false;
  const projectId = rows[0]?.project_id ?? scopeProjectId ?? "";
  const cached = replaceReportId || removeIds?.length ? (await loadPatients(projectId)).rows : [];
  const toRemove = new Map<string, string>(); // patient id -> project id (for the cache key)
  if (replaceReportId) for (const r of cached.filter((x) => x.report_id === replaceReportId)) toRemove.set(r.id, r.project_id);
  for (const id of removeIds ?? []) { const r = cached.find((x) => x.id === id); if (r) toRemove.set(id, r.project_id); }
  for (const [id, pid] of toRemove) {
    const res = await offlineMutate({ table: "eye_daily_patients", action: "delete", id, userId });
    queued = queued || res.queued;
    await cachePatchRows(patientCacheKey(pid), id, null);
  }
  for (const p of rows) {
    const id = p.id || crypto.randomUUID();
    const values = { ...p, id, created_by: userId };
    const res = await offlineMutate({ table: "eye_daily_patients", action: "insert", values, userId });
    queued = queued || res.queued;
    await patchEyeCache(patientCacheKey(p.project_id), id, values);
  }
  window.dispatchEvent(new Event("eye-report-saved"));
  return { queued };
}

/** Account-free: queue the day's screenings on the device and try to send them. */
export async function saveDevicePatients(rows: PatientPayload[], device: { deviceId: string; projectId: string; label: string }) {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const first = rows[0];
  await saveSavedEntry({
    id, userId: `device:${device.deviceId}`, formId: "eye_wgss", formName: "Eye Health WG-SS Screenings",
    displayName: `${first?.facility_name ?? "Facility"} · ${first?.report_date ?? ""} · ${rows.length} patients`, formDescription: "", projectId: device.projectId,
    questions: [], groups: [], geofence: null, settings: { kind: "eye_wgss" }, responses: { patients: rows } as any, gps: null,
    submissionData: { patients: rows.map((p) => ({ ...p, id: p.id || crypto.randomUUID(), collector_label: device.label })) } as any, status: "finalized",
    createdAt: now, updatedAt: now, finalizedAt: now, submissionId: id, offline: !navigator.onLine, deviceId: device.deviceId,
  } as any);
  if (navigator.onLine) void syncDeviceRecords().catch(() => undefined);
  return id;
}

export async function listDevicePatients(deviceId: string, projectId: string): Promise<EyePatientRow[]> {
  const lists = await Promise.all([listAllSavedEntries("finalized"), listAllSavedEntries("sent")]);
  return lists.flat()
    .filter((e) => e.settings?.["kind"] === "eye_wgss" && e.userId === `device:${deviceId}` && e.projectId === projectId)
    .flatMap((e) => (((e.submissionData as any)?.patients ?? []) as any[]).map((p, i) => ({ ...p, id: p.id ?? `${e.id}-${i}`, _status: e.status } as EyePatientRow)));
}
