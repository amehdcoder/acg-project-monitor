// Server-only: the Kobo forms connected on the Integrated Supervisory Checklist page, read and written with the
// access kept for each connection. That access never leaves the server.
import { apiError } from "@/lib/api-route";

import { koboFormRefusal, type KoboRecord } from "./mobile-kobo";
import { koboAssetUrl, koboSubmissionUrl } from "./mobile-quiz";

export interface KoboFeed {
  id: string;
  name: string;
  server_url: string;
  form_uid: string;
  api_token: string | null;
}

/** The connections published on the Checklist page, oldest first, as the page lists them. */
export async function checklistFeeds(feedId?: string): Promise<KoboFeed[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  let query = supabaseAdmin.from("checklist_dashboard_feeds").select("id, name, server_url, form_uid, api_token").eq("is_active", true);
  if (feedId) query = query.eq("id", feedId);
  const { data, error } = await query.order("created_at", { ascending: true }).limit(50);
  if (error) throw error;
  return data;
}

async function koboGet(feed: KoboFeed, url: string, ms: number): Promise<unknown> {
  if (!feed.api_token) throw apiError(409, "No KoboToolbox access is saved for this form. An administrator needs to connect it again on the Integrated Supervisory Checklist page.");
  let reply: Response;
  try {
    reply = await fetch(url, { redirect: "error", headers: { Authorization: `Token ${feed.api_token}`, Accept: "application/json" }, signal: AbortSignal.timeout(ms) });
  } catch {
    throw apiError(503, "KoboToolbox could not be reached just now.");
  }
  if (!reply.ok) {
    console.warn("Kobo did not describe a checklist form", reply.status);
    throw apiError(reply.status === 401 || reply.status === 403 || reply.status === 404 ? 409 : 503, koboFormRefusal(reply.status, null) ?? "KoboToolbox could not describe this form just now.");
  }
  return await reply.json();
}

export interface KoboAssetHead {
  name: string | null;
  active: boolean;
  questionCount: number;
  updatedAt: string;
}

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const iso = (value: unknown): string => {
  const at = typeof value === "string" ? new Date(value) : null;
  return at && !Number.isNaN(at.getTime()) ? at.toISOString() : new Date(0).toISOString();
};

function headOf(asset: Record<string, unknown>): KoboAssetHead {
  const summary = isObject(asset["summary"]) ? asset["summary"] : {};
  return {
    name: typeof asset["name"] === "string" && asset["name"].trim() ? asset["name"].trim() : null,
    active: asset["deployment__active"] === true && asset["deployment_status"] !== "archived",
    questionCount: typeof summary["row_count"] === "number" ? summary["row_count"] : 0,
    // The day the form was last deployed: what KoboCollect would fetch as a new version.
    updatedAt: iso(asset["date_deployed"] ?? asset["date_modified"]),
  };
}

/** A form's name, state and version without its questions: small enough to read for every connection in a list. */
export async function koboHead(feed: KoboFeed): Promise<KoboAssetHead | null> {
  const asset = koboAssetUrl(feed.server_url, feed.form_uid);
  if (!asset) return null;
  const url = `${asset.slice(0, asset.indexOf("/api/v2/"))}/api/v2/assets/?format=json&limit=1&q=${encodeURIComponent(`uid:${feed.form_uid}`)}`;
  try {
    const found = await koboGet(feed, url, 12_000);
    const first = isObject(found) && Array.isArray(found["results"]) ? found["results"][0] : null;
    return isObject(first) ? headOf(first) : null;
  } catch {
    return null;
  }
}

/** The whole form as KoboToolbox holds it now. */
export async function koboAsset(feed: KoboFeed): Promise<{ head: KoboAssetHead; content: unknown }> {
  const url = koboAssetUrl(feed.server_url, feed.form_uid);
  if (!url) throw apiError(409, "The KoboToolbox form is not set up correctly. An administrator needs to connect it again on the Integrated Supervisory Checklist page.");
  const asset = await koboGet(feed, url, 30_000);
  if (!isObject(asset)) throw apiError(503, "KoboToolbox could not describe this form just now.");
  return { head: headOf(asset), content: asset["content"] };
}

const encoder = new TextEncoder();

/**
 * Puts one record into the Kobo form the way KoboCollect does, pictures with it. Sending the same record again is
 * safe: Kobo keeps one submission per instance id.
 */
export async function sendChecklistRecord(feed: KoboFeed, record: KoboRecord, pictures: ReadonlyMap<string, Uint8Array>): Promise<void> {
  const url = koboSubmissionUrl(feed.server_url);
  if (!url) throw apiError(409, "The KoboToolbox form is not set up correctly. An administrator needs to connect it again on the Integrated Supervisory Checklist page.");
  if (!feed.api_token) throw apiError(409, "No KoboToolbox access is saved for this form. An administrator needs to connect it again on the Integrated Supervisory Checklist page.");
  const boundary = `----Amehnities${crypto.randomUUID().replace(/-/g, "")}`;
  const parts: Uint8Array[] = [encoder.encode(`--${boundary}\r\nContent-Disposition: form-data; name="xml_submission_file"; filename="submission.xml"\r\nContent-Type: text/xml\r\n\r\n${record.xml}\r\n`)];
  for (const file of record.files) {
    const bytes = pictures.get(file.photoId);
    if (!bytes) throw apiError(400, "A picture for this entry was not received. Send the entry again.");
    parts.push(encoder.encode(`--${boundary}\r\nContent-Disposition: form-data; name="${file.name}"; filename="${file.name}"\r\nContent-Type: image/jpeg\r\n\r\n`), bytes, encoder.encode("\r\n"));
  }
  parts.push(encoder.encode(`--${boundary}--\r\n`));
  const body = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let at = 0;
  for (const part of parts) {
    body.set(part, at);
    at += part.length;
  }
  let status: number;
  try {
    const reply = await fetch(url, {
      method: "POST",
      redirect: "error",
      headers: { Authorization: `Token ${feed.api_token}`, "X-OpenRosa-Version": "1.0", "Content-Type": `multipart/form-data; boundary=${boundary}` },
      body,
      signal: AbortSignal.timeout(45_000),
    });
    status = reply.status;
  } catch {
    throw apiError(503, "KoboToolbox could not be reached just now.");
  }
  // 201: taken; 202: Kobo already holds this record.
  if (status === 201 || status === 202) return;
  console.warn("Kobo did not take a checklist entry", status);
  let archived: boolean | null = null;
  if (status !== 402 && status !== 401 && status !== 403) {
    const head = await koboHead(feed);
    archived = head ? !head.active : null;
  }
  const said = koboFormRefusal(status, archived);
  // A reason the person can do nothing about on the phone keeps the entry in Ready to send with the reason shown.
  if (said) throw apiError(409, said);
  throw apiError(status >= 500 ? 503 : 409, `KoboToolbox did not take this entry (answer ${status}).`);
}

/** Tells every open Checklist Dashboard that the form has a new entry, as Kobo's own notice does. */
export async function wakeChecklistDashboards(formUid: string, entryId: string): Promise<void> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("kobo_sync_events").insert({ project_id: null, kobo_uuid: entryId, entry_id: null, status: "checklist_sync", message: formUid });
    if (error) console.warn("Checklist dashboards were not woken", error.message);
  } catch (error) {
    console.warn("Checklist dashboards were not woken", error instanceof Error ? error.message : error);
  }
}
