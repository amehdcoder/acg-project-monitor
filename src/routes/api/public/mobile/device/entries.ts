import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { isDashboardForm, isFillable } from "@/lib/api-schemas/mobile";
import { ACCESS_ENDED, collectProblem, DeviceToken } from "@/lib/api-schemas/mobile-device";
import { deviceContext, edge, type DeviceContext } from "@/lib/api-schemas/mobile-device.server";
import { MicroplanProblem, microplanMarks, microplanRowIds, toMicroplanRows } from "@/lib/api-schemas/mobile-microplan";
import { REPEAT_QUESTION, repeatAnswer } from "@/lib/microplanning/repeatEntry";
import { PHOTO_BUCKET } from "@/lib/api-schemas/mobile-photos";
import { pictureIds, withImages } from "@/lib/api-schemas/mobile-pictures";
import {
  isEyeCorrection,
  NO_CHOICES,
  parseSpecialId,
  specialPhotoPath,
  SpecialProblem,
  specialProblem,
  toEyeDailyRow,
  toEyeScreeningRows,
  toEyeWgRow,
  toSeeclearRow,
  type BuildContext,
} from "@/lib/api-schemas/mobile-special";
import { eyeFacilities, storedSpecialCode } from "@/lib/api-schemas/mobile-special.server";

const Location = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracy: z.number().nonnegative().nullable().optional(),
});

interface DeviceRecord {
  id: string;
  kind?: "microplan" | "eye_daily" | "eye_wgss" | "seeclear";
  formId: string;
  data: Record<string, unknown>;
  submissionUuid?: string;
  clientSubmittedAt?: string;
  submittedAt?: string;
  location?: { lat: number; lng: number } | null;
}

/** Saves records through the function the web's joined devices use. Throws the refusal the phone shows. */
async function collect(token: string, record: DeviceRecord): Promise<void> {
  const reply = await edge("project-collect", { records: [record] }, token);
  if (reply.status === 401) throw apiError(403, ACCESS_ENDED);
  if (reply.status === 403 || reply.status === 409) throw apiError(reply.status, collectProblem(reply.body["error"]));
  if (reply.status !== 200) throw apiError(502, "The server could not save this entry just now. It is kept on this phone; try again later.");
  const accepted = Array.isArray(reply.body["accepted"]) ? reply.body["accepted"].map(String) : [];
  if (accepted.includes(record.id)) return;
  const rejected = (Array.isArray(reply.body["rejected"]) ? reply.body["rejected"] : []).find((item) => !!item && typeof item === "object" && String((item as { id?: unknown }).id) === record.id) as { reason?: unknown } | undefined;
  // A write the server could not make is its own trouble, not the entry's: the entry stays ready.
  if (!rejected || rejected.reason === "write_failed") throw apiError(502, "The server could not save this entry just now. It is kept on this phone; try again later.");
  throw apiError(400, collectProblem(rejected.reason));
}

/** The entries of one form, saved together: a refusal of any of them is the refusal of the form. */
async function collectAll(token: string, records: DeviceRecord[]): Promise<void> {
  if (records.length === 1 && records[0]) return collect(token, records[0]);
  const reply = await edge("project-collect", { records }, token);
  if (reply.status === 401) throw apiError(403, ACCESS_ENDED);
  if (reply.status === 403 || reply.status === 409) throw apiError(reply.status, collectProblem(reply.body["error"]));
  const trouble = apiError(502, "The server could not save this entry just now. It is kept on this phone; try again later.");
  if (reply.status !== 200) throw trouble;
  const accepted = new Set(Array.isArray(reply.body["accepted"]) ? reply.body["accepted"].map(String) : []);
  if (records.every((record) => accepted.has(record.id))) return;
  const reasons = (Array.isArray(reply.body["rejected"]) ? reply.body["rejected"] : []).map((item) => String((item as { reason?: unknown } | null)?.reason ?? ""));
  const refusal = reasons.find((reason) => reason && reason !== "write_failed" && reason !== "held_with_declined_entry");
  if (!refusal) throw trouble;
  throw apiError(refusal.startsWith("already_on_dashboard") || refusal.startsWith("recorded_by_settlements") ? 409 : 400, collectProblem(refusal));
}

const PICTURE = /^picture:([0-9a-f-]{36})$/;

/** The pictures this phone sent ahead of the entry, by id. Throws when one of them did not arrive. */
async function picturesOf(device: DeviceContext, entryId: string, answers: Record<string, unknown>): Promise<Map<string, string>> {
  const ids = pictureIds(answers);
  if (!ids.length || !device.collectorUserId) return new Map();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("mobile_form_pictures").select("id, image").eq("user_id", device.collectorUserId).eq("entry_id", entryId).in("id", ids);
  if (error) throw error;
  const images = new Map(data.map((row) => [row.id.toLowerCase(), row.image]));
  if (ids.some((id) => !images.has(id))) throw apiError(400, "A picture for this entry was not received. Send the entry again.");
  return images;
}

async function forget(device: DeviceContext, entryId: string): Promise<void> {
  if (!device.collectorUserId) return;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // Best effort: a picture left behind is dropped later.
  await supabaseAdmin.from("mobile_form_pictures").delete().eq("user_id", device.collectorUserId).eq("entry_id", entryId);
}

const bytesOf = (base64: string): Uint8Array => Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));

/**
 * Puts a purpose-built form's pictures where the web keeps them and returns the answers naming them. `place` gives
 * the store and path for one picture question.
 */
async function storePictures(
  answers: Record<string, unknown>,
  images: Map<string, string>,
  place: (key: string, photoId: string) => { bucket: "seeclear-evidence" | typeof PHOTO_BUCKET; path: string; answer: string },
): Promise<{ answers: Record<string, unknown>; stored: Record<string, string> }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const out = { ...answers };
  const stored: Record<string, string> = {};
  for (const [key, value] of Object.entries(answers)) {
    const id = typeof value === "string" ? PICTURE.exec(value)?.[1] : undefined;
    const image = id ? images.get(id) : undefined;
    if (!id || !image) continue;
    const at = place(key, id);
    // Storing the same picture again after a lost reply replaces it with itself.
    const { error } = await supabaseAdmin.storage.from(at.bucket).upload(at.path, bytesOf(image), { contentType: "image/jpeg", upsert: true });
    if (error) throw apiError(502, "The server could not keep a picture just now. The entry is kept on this phone; try again later.");
    out[key] = at.answer;
    stored[key] = at.path;
  }
  return { answers: out, stored };
}

export const Route = createFileRoute("/api/public/mobile/device/entries")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "sendDeviceEntry",
        summary: "Send one finished entry from a phone that joined a project without an account; sending the same entryId again is safe",
        // The device token is the caller's proof. It is checked here and again by the function that saves the entry.
        public: true,
        input: z.object({
          token: DeviceToken,
          kind: z.enum(["form", "special", "microplan"]),
          /** The id the form was kept under on the phone. */
          formId: z.string().min(1).max(160),
          /** Made on the phone when the entry is finalized, so a retry never creates a second one. */
          entryId: z.uuid(),
          answers: z.record(z.string(), z.unknown()),
          location: Location.nullable().optional(),
          completedAt: z.iso.datetime({ offset: true }),
        }),
        output: z.object({ id: z.uuid(), alreadySent: z.boolean() }),
        handler: async ({ input }) => {
          const device = await deviceContext(input.token);
          if (!device.collectorUserId) throw apiError(409, collectProblem("collection_account_missing"));
          const entryId = input.entryId.toLowerCase();
          const sent = { id: entryId, alreadySent: false };
          const images = await picturesOf(device, entryId, input.answers);
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const stamps = { submissionUuid: entryId, clientSubmittedAt: input.completedAt, submittedAt: input.completedAt };

          if (input.kind === "form") {
            if (!device.allowForms) throw apiError(403, collectProblem("forms_not_allowed"));
            const { data: form, error } = await supabaseAdmin.from("forms").select("id, name, project_id, settings, questions").eq("id", input.formId).maybeSingle();
            if (error) throw error;
            if (!form || isDashboardForm(form.settings) || storedSpecialCode(form)) throw apiError(404, "Form not found");
            if (!isFillable(form)) throw apiError(400, "This form cannot be filled in from the mobile app yet");
            const settings = form.settings as Record<string, unknown> | null;
            if (settings?.["requireLocation"] === true && !input.location) throw apiError(400, "This form needs your location before it can be sent");
            const location = input.location ? { lat: input.location.lat, lng: input.location.lng } : null;
            // A picture question holds the image itself, as on the web.
            const answers = withImages(input.answers, images) ?? input.answers;
            await collect(input.token, {
              id: entryId,
              formId: form.id,
              ...stamps,
              location,
              data: {
                ...answers,
                form_metadata: {
                  form_name: form.name,
                  respondent_name: device.label || "Field collector",
                  collector_label: device.label,
                  device_id: device.deviceId,
                  project_id: device.projectId,
                  local_saved_at: input.completedAt,
                  source: "mobile_app_device",
                  auto_gps: location,
                  auto_gps_used: !!location,
                  gps_accuracy_m: input.location?.accuracy ?? null,
                },
              },
            });
            await forget(device, entryId);
            return sent;
          }

          if (input.kind === "microplan") {
            if (!device.allowMicroplanning) throw apiError(403, collectProblem("microplanning_not_allowed"));
            let rows: ReturnType<typeof toMicroplanRows>;
            try {
              rows = toMicroplanRows(input.answers);
            } catch (error) {
              if (error instanceof MicroplanProblem) throw apiError(400, error.message);
              throw error;
            }
            // The community and each settlement go under ids worked out from the form's, so a form sent again adds nothing twice.
            const ids = await microplanRowIds(entryId, rows.length);
            const marks = microplanMarks(ids);
            // Whether the collector says this corrects an entry already on the dashboard, or is a different place.
            const repeat = repeatAnswer(input.answers[REPEAT_QUESTION]);
            await collectAll(input.token, rows.map((row, at) => {
              const mark = marks[at] ?? null;
              return { id: ids[at] ?? entryId, kind: "microplan" as const, formId: "microplan", ...stamps, data: { ...row, ...(mark ? { ame_microplan: mark } : {}), ...(repeat ? { ame_repeat: repeat } : {}) } as unknown as Record<string, unknown> };
            }));
            return sent;
          }

          const parsed = parseSpecialId(input.formId);
          if (!parsed || parsed.projectId !== device.projectId.toLowerCase()) throw apiError(404, "Form not found");
          const context: BuildContext = { userId: device.collectorUserId, entryId, projectId: device.projectId, completedAt: input.completedAt };
          try {
            if (parsed.code === "seeclear") {
              if (!device.allowSeeclear) throw apiError(403, collectProblem("seeclear_not_allowed"));
              // Evidence from a joined device is kept under device/<entry>/<slot>, where the web's devices keep theirs.
              const pictured = await storePictures(input.answers, images, (key, photoId) => ({
                bucket: "seeclear-evidence",
                path: `device/${entryId}/${key.replace(/^evidence_/, "")}.jpg`,
                answer: specialPhotoPath("seeclear", context, photoId),
              }));
              const problem = specialProblem("seeclear", pictured.answers, context);
              if (problem) throw apiError(400, problem);
              const row = toSeeclearRow(pictured.answers, context);
              const evidence = Object.fromEntries(Object.entries(pictured.stored).map(([key, path]) => [key.replace(/^evidence_/, ""), path]));
              await collect(input.token, { id: entryId, kind: "seeclear", formId: "seeclear", ...stamps, data: { ...row, evidence } });
              await forget(device, entryId);
              return sent;
            }
            if (parsed.code === "eye_daily" || parsed.code === "eye_wg") {
              const facilities = await eyeFacilities(supabaseAdmin, device.projectId);
              const chosen = typeof input.answers["facility"] === "string" ? input.answers["facility"] : "";
              const facility = chosen ? (facilities.find((item) => item.id === chosen) ?? null) : null;
              if (chosen && !facility) throw apiError(400, "That facility is no longer on this project's list. Download the form again and choose the facility.");
              if (parsed.code === "eye_wg") {
                const problem = specialProblem("eye_wg", input.answers, context, { ...NO_CHOICES, facilities });
                if (problem) throw apiError(400, problem);
                const patient = toEyeWgRow(input.answers, facility, context);
                await collect(input.token, { id: entryId, kind: "eye_wgss", formId: "eye_wgss", ...stamps, data: { patients: [patient] } });
                return sent;
              }
              if (isEyeCorrection(input.answers)) throw apiError(400, "A correction of a report already sent is made from a signed-in account. Choose \"New report\" for a day not yet reported.");
              // Source documents go where the web keeps them: the project's eye reports, under this entry.
              const pictured = await storePictures(input.answers, images, (_key, photoId) => {
                const path = specialPhotoPath("eye_daily", context, photoId);
                return { bucket: PHOTO_BUCKET, path, answer: path };
              });
              const problem = specialProblem("eye_daily", pictured.answers, context, { ...NO_CHOICES, facilities });
              if (problem) throw apiError(400, problem);
              const row = toEyeDailyRow(pictured.answers, facility, context);
              const patients = toEyeScreeningRows(pictured.answers, row, entryId, context);
              await collect(input.token, { id: entryId, kind: "eye_daily", formId: "eye_daily", ...stamps, data: row as unknown as Record<string, unknown> });
              // The patients screened in the report follow it; each keeps an id made from the report's, so a resend saves none twice.
              // The collection service takes 200 patients at a time; each keeps its own id, so a part sent twice saves none twice.
              for (let at = 0; at < patients.length; at += 200) await collect(input.token, { id: entryId, kind: "eye_wgss", formId: "eye_wgss", ...stamps, data: { patients: patients.slice(at, at + 200) } });
              await forget(device, entryId);
              return sent;
            }
          } catch (error) {
            if (error instanceof SpecialProblem) throw apiError(400, error.message);
            throw error;
          }
          throw apiError(403, "This form needs a signed-in account.");
        },
      }),
    ),
  },
});
