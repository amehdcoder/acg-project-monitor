import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { outcomeLabel, VISIT_OUTCOMES, VISITOR_ROLES } from "@/lib/api-schemas/mobile-records";
import { loadRecordsAccess } from "@/lib/api-schemas/mobile-records.server";

const tomorrow = () => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

export const Route = createFileRoute("/api/public/mobile/follow-ups")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "recordFollowUp",
        summary: "Document one follow-up visit to a beneficiary; sending the same id again is safe",
        input: z.object({
          /** Made on the phone when the follow-up is saved, so a retry never documents it twice. */
          id: z.uuid(),
          beneficiaryId: z.uuid(),
          visitedOn: z.iso.date(),
          visitorRole: z.string().trim().min(1).max(40),
          visitorName: z.string().trim().max(160).nullable().optional(),
          foundAtHome: z.boolean(),
          outcome: z.string().trim().min(1).max(60),
          nextAppointmentDate: z.iso.date().nullable().optional(),
          actionTaken: z.string().trim().max(2000).nullable().optional(),
          notes: z.string().trim().max(2000).nullable().optional(),
          latitude: z.number().min(-90).max(90).nullable().optional(),
          longitude: z.number().min(-180).max(180).nullable().optional(),
        }),
        output: z.object({
          id: z.uuid(),
          beneficiaryId: z.uuid(),
          visitedOn: z.string(),
          outcome: z.string(),
          outcomeLabel: z.string(),
          nextAppointmentDate: z.string().nullable(),
          /** False when the visit is documented but this account may not change the person's record itself. */
          recordUpdated: z.boolean(),
        }),
        handler: async ({ input, supabase, userId }) => {
          const account = await requireActiveAccount(supabase, userId);
          const person = await supabase.from("beneficiaries").select("id, project_id, module_id").eq("id", input.beneficiaryId).maybeSingle();
          if (person.error) throw person.error;
          if (!person.data) throw apiError(404, "Record not found");
          const subject = person.data;
          const facts = await loadRecordsAccess(supabase, userId, subject.project_id);
          if (!facts.access.documentFollowUp) throw apiError(403, "Your account is not set up to document follow-ups on this project");

          const outcome = VISIT_OUTCOMES.find((item) => item.value === input.outcome);
          if (!outcome) throw apiError(400, "That outcome is not one the register knows");
          if (!VISITOR_ROLES.some((role) => role.value === input.visitorRole)) throw apiError(400, "Choose who made the visit");
          if (input.visitedOn > tomorrow()) throw apiError(400, "The visit date cannot be in the future");
          const next = input.nextAppointmentDate || null;
          if (next && next < input.visitedOn) throw apiError(400, "The next appointment cannot be before the visit");

          const reply = (recordUpdated: boolean) => ({
            id: input.id,
            beneficiaryId: subject.id,
            visitedOn: input.visitedOn,
            outcome: outcome.value,
            outcomeLabel: outcomeLabel(outcome.value),
            nextAppointmentDate: next,
            recordUpdated,
          });

          // The same follow-up arriving twice (a retry after a lost reply) is a success, not a second visit.
          const [same, repeated] = await Promise.all([
            supabase.from("beneficiary_home_visits").select("id").eq("id", input.id).maybeSingle(),
            supabase
              .from("beneficiary_home_visits")
              .select("id")
              .eq("beneficiary_id", subject.id)
              .eq("status", "completed")
              .eq("reported_by", userId)
              .eq("visited_on", input.visitedOn)
              .eq("outcome", outcome.value)
              .limit(1),
          ]);
          if (same.error) throw same.error;
          if (repeated.error) throw repeated.error;
          if (same.data || repeated.data.length) return reply(true);

          const report = {
            status: "completed",
            outcome: outcome.value,
            outcome_notes: input.notes || null,
            visitor_role: input.visitorRole,
            visitor_name: input.visitorName || account.name,
            visited_on: input.visitedOn,
            visited_at: new Date(`${input.visitedOn}T12:00:00Z`).toISOString(),
            found_at_home: input.foundAtHome,
            next_appointment_date: next,
            action_taken: input.actionTaken || null,
            latitude: input.latitude ?? null,
            longitude: input.longitude ?? null,
            reported_by: userId,
          };

          // A visit this person was sent on is reported back onto that visit; otherwise the follow-up is a new one.
          const open = await supabase
            .from("beneficiary_home_visits")
            .select("id")
            .eq("beneficiary_id", subject.id)
            .in("status", ["dispatched", "in_progress"])
            .or(`assigned_to.eq.${userId},created_by.eq.${userId}`)
            .order("due_date", { ascending: true, nullsFirst: false })
            .limit(1);
          if (open.error) throw open.error;
          let reported = false;
          const openId = open.data[0]?.id;
          if (openId) {
            const updated = await supabase.from("beneficiary_home_visits").update(report).eq("id", openId).select("id");
            if (updated.error) throw updated.error;
            reported = updated.data.length > 0;
          }
          if (!reported) {
            const inserted = await supabase.from("beneficiary_home_visits").insert({
              id: input.id,
              project_id: subject.project_id,
              module_id: subject.module_id,
              beneficiary_id: subject.id,
              reasons: [],
              ...report,
            });
            if (inserted.error && inserted.error.code !== "23505") throw inserted.error;
          }

          // Carry the result onto the person's record where this account may change it; the work lists read the
          // visit itself, so they are right either way.
          const patch: { next_follow_up_date?: string; status?: string } = {};
          if (next) patch.next_follow_up_date = next;
          if (outcome.status) patch.status = outcome.status;
          let recordUpdated = true;
          if (Object.keys(patch).length) {
            const changed = await supabase.from("beneficiaries").update(patch).eq("id", subject.id).select("id");
            recordUpdated = !changed.error && changed.data.length > 0;
          }
          return reply(recordUpdated);
        },
      }),
    ),
  },
});
