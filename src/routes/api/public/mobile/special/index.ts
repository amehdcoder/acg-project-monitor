import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import type { Json } from "@/integrations/supabase/types";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import {
  bloombergSchoolKey,
  countSpecialQuestions,
  NO_CHOICES,
  parseSpecialId,
  SpecialFormSummary,
  specialMeta,
  SpecialProblem,
  specialProblem,
  toBloombergRow,
  toBmzRow,
  toEyeDailyRow,
  toEyeScreeningRows,
  withScreenedDisability,
  toIrfRow,
  isEyeCorrection,
  toAcsmRow,
  toEyeWgRow,
  toSarmaanData,
  toSbcRow,
  toSeeclearRow,
  type BuildContext,
} from "@/lib/api-schemas/mobile-special";
import { bloombergSchool, eyeFacilities, offeredSpecialForms } from "@/lib/api-schemas/mobile-special.server";

const Location = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracy: z.number().nonnegative().nullable().optional(),
});

const asJson = (value: unknown) => value as NonNullable<Json>;

export const Route = createFileRoute("/api/public/mobile/special/")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listSpecialForms",
        summary: "The purpose-built forms (Bloomberg, BMZ and See Clear Eye Health, SARMAAN) the caller may fill in, per project",
        output: z.object({ forms: z.array(SpecialFormSummary) }),
        handler: async ({ supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const offered = await offeredSpecialForms(supabase, userId);
          return {
            forms: offered.flatMap((form) => {
              const meta = specialMeta(form.code);
              if (!meta) return [];
              return [
                {
                  id: form.id,
                  code: form.code,
                  projectId: form.project.id,
                  projectName: form.project.name,
                  name: meta.name,
                  description: meta.description,
                  questionCount: countSpecialQuestions(form.code),
                  updatedAt: form.updatedAt,
                },
              ];
            }),
          };
        },
      }),
      apiPost({
        name: "submitSpecialEntry",
        summary: "Send one filled-in special form; sending the same entryId again is safe",
        input: z.object({
          /** The id the form was downloaded under. */
          formId: z.string().min(1).max(160),
          /** Made on the phone when the entry is finalized, so a retry never creates a second one. */
          entryId: z.uuid(),
          answers: z.record(z.string(), z.unknown()),
          location: Location.nullable().optional(),
          completedAt: z.iso.datetime({ offset: true }),
        }),
        output: z.object({ id: z.uuid(), alreadySent: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const parsed = parseSpecialId(input.formId);
          if (!parsed) throw apiError(404, "Form not found");
          // The same rule that lists the form decides whether this account may send it.
          const form = (await offeredSpecialForms(supabase, userId)).find((item) => item.id === input.formId.trim().toLowerCase());
          if (!form) throw apiError(403, "Your account is no longer set up to send this form");
          const entryId = input.entryId.toLowerCase();
          const context: BuildContext = { userId, entryId, projectId: form.project.id, completedAt: input.completedAt };
          const facilities = form.code === "eye_daily" || form.code === "eye_wg" ? await eyeFacilities(supabase, form.project.id) : [];
          const problem = specialProblem(form.code, input.answers, context, { ...NO_CHOICES, facilities });
          if (problem) throw apiError(400, problem);
          const sent = { id: entryId, alreadySent: false };
          const again = { id: entryId, alreadySent: true };
          const taken = apiError(409, "This entry was already sent from another account");

          try {
            if (form.code === "bloomberg") {
              const school = await bloombergSchool(supabase, bloombergSchoolKey(input.answers));
              if (!school) throw apiError(400, "That school is no longer on your list. Download the form again and choose the school.");
              const row = toBloombergRow(input.answers, school, context);
              const { error } = await supabase.from("bloomberg_validations").insert({ ...row, verification: asJson(row.verification), enrolment: asJson(row.enrolment), specified_locations: asJson(row.specified_locations), evidence: asJson(row.evidence) });
              if (!error) return sent;
              if (error.code !== "23505") throw error;
              const existing = await supabase.from("bloomberg_validations").select("id").eq("id", entryId).eq("validator_id", userId).maybeSingle();
              if (!existing.data) throw taken;
              return again;
            }
            if (form.code === "bmz") {
              const row = toBmzRow(input.answers, context);
              const { error } = await supabase.from("bmz_monitoring").insert({ ...row, primary_activities: asJson(row.primary_activities), challenges: asJson(row.challenges), suggestions: asJson(row.suggestions) });
              if (!error) return sent;
              if (error.code !== "23505") throw error;
              const existing = await supabase.from("bmz_monitoring").select("id").eq("id", entryId).eq("monitor_id", userId).maybeSingle();
              if (!existing.data) throw taken;
              return again;
            }
            if (form.code === "eye_daily") {
              const chosen = typeof input.answers["facility"] === "string" ? input.answers["facility"] : "";
              const facility = chosen ? (facilities.find((item) => item.id === chosen) ?? null) : null;
              if (chosen && !facility) throw apiError(400, "That facility is no longer on this project's list. Download the form again and choose the facility.");
              const row = toEyeDailyRow(input.answers, facility, context);
              // The patients screened in the report are saved once the report is: each keeps an id made from the
              // report's, so a report sent again after a lost reply never saves a patient twice.
              const withScreenings = async (reportId: string, done: { id: string; alreadySent: boolean }) => {
                const patients = toEyeScreeningRows(input.answers, row, reportId, context);
                if (patients.length) {
                  const saved = await supabase
                    .from("eye_daily_patients")
                    .upsert(patients.map((patient) => ({ ...patient, wg_ss: asJson(patient.wg_ss) })), { onConflict: "id", ignoreDuplicates: true });
                  if (saved.error) throw saved.error;
                }
                return done;
              };
              if (isEyeCorrection(input.answers)) {
                // A correction replaces the figures of the report already held for this facility and day. The source
                // documents sent earlier are kept and the new ones added, so no evidence is lost.
                const held = await supabase
                  .from("eye_daily_reports")
                  .select("id, attachments")
                  .eq("project_id", row.project_id)
                  .ilike("facility_name", row.facility_name.replace(/[\\%_]/g, "\\$&"))
                  .eq("report_date", row.report_date)
                  .maybeSingle();
                if (held.error) throw held.error;
                if (held.data && held.data.id !== entryId) {
                  const earlier = (Array.isArray(held.data.attachments) ? held.data.attachments : []).filter(
                    (item) => !!item && typeof item === "object" && !Array.isArray(item) && !row.attachments.some((added) => added.ref === (item as { ref?: unknown }).ref),
                  );
                  const changed = await supabase
                    .from("eye_daily_reports")
                    .update({
                      facility_id: row.facility_id,
                      state: row.state,
                      lga: row.lga,
                      summary: asJson(row.summary),
                      csom: row.csom ? asJson(row.csom) : null,
                      notes: row.notes,
                      prepared_by: row.prepared_by,
                      confirmed_by: row.confirmed_by,
                      attachments: asJson([...earlier, ...row.attachments]),
                      gps: asJson(row.gps),
                    })
                    .eq("id", held.data.id)
                    .select("id");
                  if (changed.error) throw changed.error;
                  if (!changed.data.length) throw apiError(403, "Only the person who sent that report, or an administrator, can correct it.");
                  const corrected = await withScreenings(held.data.id, { id: held.data.id, alreadySent: false });
                  // Earlier screenings still decide the count even when this correction adds no patients.
                  const all = await supabase.from("eye_daily_patients").select("sex, age_band, has_disability").eq("report_id", held.data.id);
                  if (all.error) throw all.error;
                  // Without any screenings, keep the manually entered disability figures.
                  if (all.data.length) {
                    const counted = await supabase
                      .from("eye_daily_reports")
                      .update({ summary: asJson(withScreenedDisability(row.summary, all.data)) })
                      .eq("id", held.data.id);
                    if (counted.error) throw counted.error;
                  }
                  return corrected;
                }
              }
              const { error } = await supabase.from("eye_daily_reports").insert({ ...row, summary: asJson(row.summary), csom: row.csom ? asJson(row.csom) : null, attachments: asJson(row.attachments), gps: asJson(row.gps) });
              if (!error) return await withScreenings(entryId, sent);
              if (error.code !== "23505") throw error;
              const existing = await supabase.from("eye_daily_reports").select("id").eq("id", entryId).eq("created_by", userId).maybeSingle();
              if (existing.data) return await withScreenings(entryId, again);
              // One report per facility per day: a second one is an edit, which the web app makes.
              throw apiError(409, `A report for ${row.facility_name} on ${row.report_date} already exists. To change it, fill the form in again and choose "Correction of a report already sent".`);
            }
            if (form.code === "eye_wg") {
              const chosen = typeof input.answers["facility"] === "string" ? input.answers["facility"] : "";
              const facility = chosen ? (facilities.find((item) => item.id === chosen) ?? null) : null;
              if (chosen && !facility) throw apiError(400, "That facility is no longer on this project's list. Download the form again and choose the facility.");
              const row = toEyeWgRow(input.answers, facility, context);
              const { error } = await supabase.from("eye_daily_patients").insert({ ...row, wg_ss: asJson(row.wg_ss) });
              if (!error) return sent;
              if (error.code !== "23505") throw error;
              const existing = await supabase.from("eye_daily_patients").select("id").eq("id", entryId).eq("created_by", userId).maybeSingle();
              if (!existing.data) throw taken;
              return again;
            }
            if (form.code === "acsm" || form.code === "sbc") {
              // A report with no position of its own takes where the phone was when it was finalized, as on the web.
              const at = { lat: input.location?.lat ?? null, lng: input.location?.lng ?? null };
              let failure: { code: string } | null;
              if (form.code === "acsm") {
                const row = toAcsmRow(input.answers, context);
                failure = (await supabase.from("acsm_reports").insert({ ...row, gps_lat: row.gps_lat ?? at.lat, gps_lng: row.gps_lng ?? at.lng, evidence: asJson(row.evidence), disaggregation: asJson(row.disaggregation) })).error;
              } else {
                const row = toSbcRow(input.answers, context);
                failure = (await supabase.from("sbc_reports").insert({ ...row, gps_lat: row.gps_lat ?? at.lat, gps_lng: row.gps_lng ?? at.lng, evidence: asJson(row.evidence) })).error;
              }
              if (!failure) return sent;
              if (failure.code !== "23505") throw failure;
              const existing = await supabase.from(form.code === "acsm" ? "acsm_reports" : "sbc_reports").select("id").eq("id", entryId).eq("created_by", userId).maybeSingle();
              if (!existing.data) throw taken;
              return again;
            }
            if (form.code === "seeclear") {
              const row = toSeeclearRow(input.answers, context);
              const { error } = await supabase.from("seeclear_monitoring").insert({ ...row, team_members: asJson(row.team_members), general: asJson(row.general), equipment: asJson(row.equipment), challenges: asJson(row.challenges), recommendations: asJson(row.recommendations), evidence: asJson(row.evidence) });
              if (!error) return sent;
              if (error.code !== "23505") throw error;
              const existing = await supabase.from("seeclear_monitoring").select("id").eq("id", entryId).eq("monitor_id", userId).maybeSingle();
              if (!existing.data) throw taken;
              return again;
            }
            if (form.code === "sarmaan") {
              if (!form.storedFormId) throw apiError(404, "Form not found");
              const built = toSarmaanData(input.answers);
              const location = built.location ?? (input.location ? { lat: input.location.lat, lng: input.location.lng } : null);
              if (!location) throw apiError(400, "This form needs your location before it can be sent");
              const profile = await supabase.from("profiles").select("first_name, last_name, email").eq("user_id", userId).maybeSingle();
              const respondent = [profile.data?.first_name, profile.data?.last_name].filter(Boolean).join(" ").trim() || profile.data?.email || "Unnamed respondent";
              const now = new Date().toISOString();
              const { error } = await supabase.from("form_submissions").insert({
                id: entryId,
                form_id: form.storedFormId,
                user_id: userId,
                data: asJson({
                  ...built.data,
                  form_metadata: {
                    form_name: specialMeta(form.code)?.name ?? "Form",
                    respondent_name: respondent,
                    captured_by: userId,
                    project_id: form.project.id,
                    local_saved_at: input.completedAt,
                    source: "mobile_app",
                    auto_gps: location,
                    auto_gps_used: !built.location,
                    gps_accuracy_m: input.location?.accuracy ?? null,
                  },
                }),
                location,
                status: "sent",
                submission_type: "regular",
                submission_uuid: entryId,
                submitted_at: input.completedAt,
                client_submitted_at: input.completedAt,
                synced_at: now,
              });
              if (!error) {
                // Best effort, as on the web: a failed timestamp never fails the submission.
                await supabase.from("forms").update({ last_used_at: now }).eq("id", form.storedFormId);
                return sent;
              }
              if (error.code !== "23505") throw error;
              const existing = await supabase.from("form_submissions").select("id").eq("submission_uuid", entryId).eq("user_id", userId).maybeSingle();
              if (!existing.data) throw taken;
              return { id: existing.data.id, alreadySent: true };
            }
            const row = toIrfRow(form.code, input.answers, context);
            const { error } = await supabase.from("irf_reports").insert({ ...row, evidence: asJson(row.evidence), answers: asJson(row.answers) });
            if (!error) return sent;
            if (error.code !== "23505") throw error;
            const existing = await supabase.from("irf_reports").select("id").eq("id", entryId).eq("created_by", userId).maybeSingle();
            if (!existing.data) throw taken;
            return again;
          } catch (error) {
            if (error instanceof SpecialProblem) throw apiError(400, error.message);
            throw error;
          }
        },
      }),
    ),
  },
});
