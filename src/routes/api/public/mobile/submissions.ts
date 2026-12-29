import { forgetPictures, inlinePictures } from "@/lib/api-schemas/mobile-pictures.server";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import type { Json } from "@/integrations/supabase/types";
import { isDashboardForm, isFillable, toIso } from "@/lib/api-schemas/mobile";

const Location = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracy: z.number().nonnegative().nullable().optional(),
});

const Submission = z.object({
  id: z.uuid(),
  formId: z.uuid(),
  formName: z.string(),
  submittedAt: z.iso.datetime({ offset: true }),
});

export const Route = createFileRoute("/api/public/mobile/submissions")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listMySubmissions",
        summary: "The caller's most recent sent forms",
        output: z.object({ submissions: z.array(Submission) }),
        handler: async ({ supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const { data, error } = await supabase
            .from("form_submissions")
            .select("id, form_id, submitted_at, created_at, forms(name)")
            .eq("user_id", userId)
            .order("created_at", { ascending: false })
            .order("id", { ascending: false })
            .limit(50);
          if (error) throw error;
          return {
            submissions: data.map((row) => ({
              id: row.id,
              formId: row.form_id,
              formName: row.forms?.name ?? "Form",
              submittedAt: toIso(row.submitted_at ?? row.created_at),
            })),
          };
        },
      }),
      apiPost({
        name: "submitForm",
        summary: "Send one completed form; sending the same submissionId again is safe",
        input: z.object({
          formId: z.uuid(),
          /** Made on the phone when the form is completed, so a retry never creates a second submission. */
          submissionId: z.uuid(),
          answers: z.record(z.string(), z.unknown()),
          location: Location.nullable().optional(),
          completedAt: z.iso.datetime({ offset: true }),
        }),
        output: z.object({ id: z.uuid(), alreadySent: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const { data: form, error: formError } = await supabase
            .from("forms")
            .select("id, name, project_id, settings, status, questions")
            .eq("id", input.formId)
            .maybeSingle();
          if (formError) throw formError;
          if (!form || form.status !== "active" || isDashboardForm(form.settings)) throw apiError(404, "Form not found");
          if (!isFillable(form)) throw apiError(400, "This form cannot be filled in from the mobile app yet");
          const settings = form.settings as Record<string, unknown> | null;
          if (settings?.["requireLocation"] === true && !input.location) {
            throw apiError(400, "This form needs your location before it can be sent");
          }

          const profile = await supabase.from("profiles").select("first_name, last_name, email").eq("user_id", userId).maybeSingle();
          const respondent =
            [profile.data?.first_name, profile.data?.last_name].filter(Boolean).join(" ").trim() ||
            profile.data?.email ||
            "Unnamed respondent";
          const location = input.location ? { lat: input.location.lat, lng: input.location.lng } : null;
          // A picture question holds the image itself, as on the web: the phone sent each one ahead of the form.
          const pictures = await inlinePictures(supabase, userId, input.answers);
          const data = {
            ...pictures.answers,
            form_metadata: {
              form_name: form.name,
              respondent_name: respondent,
              captured_by: userId,
              project_id: form.project_id,
              local_saved_at: input.completedAt,
              source: "mobile_app",
              auto_gps: location,
              auto_gps_used: !!location,
              gps_accuracy_m: input.location?.accuracy ?? null,
            },
          } as NonNullable<Json>;

          const now = new Date().toISOString();
          const { error } = await supabase.from("form_submissions").insert({
            id: input.submissionId,
            form_id: form.id,
            user_id: userId,
            data,
            location,
            status: "sent",
            submission_type: "regular",
            submission_uuid: input.submissionId,
            submitted_at: input.completedAt,
            client_submitted_at: input.completedAt,
            synced_at: now,
          });
          if (error) {
            // The same submission arriving twice (a retry after a lost reply) is a success, not a duplicate.
            if (error.code !== "23505") throw error;
            const existing = await supabase
              .from("form_submissions")
              .select("id")
              .eq("submission_uuid", input.submissionId)
              .eq("user_id", userId)
              .maybeSingle();
            if (!existing.data) throw apiError(409, "This submission was already sent from another account");
            await forgetPictures(supabase, userId, pictures.ids);
            return { id: existing.data.id, alreadySent: true };
          }
          // Best effort, as on the web: a failed timestamp never fails the submission.
          await supabase.from("forms").update({ last_used_at: now }).eq("id", form.id);
          await forgetPictures(supabase, userId, pictures.ids);
          return { id: input.submissionId, alreadySent: false };
        },
      }),
    ),
  },
});
