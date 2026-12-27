import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { MobileReferral, REFERRAL_URGENCIES } from "@/lib/api-schemas/mobile-records";
import { loadRecordsAccess, loadRecordsSetup, referralAreas } from "@/lib/api-schemas/mobile-records.server";

const tomorrow = () => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

export const Route = createFileRoute("/api/public/mobile/referrals")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "recordReferral",
        summary: "Refer a beneficiary to another registered facility of the project; sending the same id again is safe",
        input: z.object({
          /** Made on the phone when the referral is saved, so a retry never refers the person twice. */
          id: z.uuid(),
          beneficiaryId: z.uuid(),
          toFacilityId: z.uuid(),
          urgency: z.string().trim().min(1).max(40),
          reason: z.string().trim().max(200).nullable().optional(),
          clinicalSummary: z.string().trim().max(4000).nullable().optional(),
          componentKey: z.string().trim().max(120).nullable().optional(),
          referralDate: z.iso.date(),
          notes: z.string().trim().max(2000).nullable().optional(),
        }),
        output: MobileReferral.extend({ beneficiaryId: z.uuid() }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const person = await supabase.from("beneficiaries").select("id, project_id, facility_id").eq("id", input.beneficiaryId).maybeSingle();
          if (person.error) throw person.error;
          if (!person.data) throw apiError(404, "Record not found");
          const subject = person.data;
          const [setup, facts] = await Promise.all([loadRecordsSetup(supabase, subject.project_id), loadRecordsAccess(supabase, userId, subject.project_id)]);
          if (!facts.access.refer) throw apiError(403, "Your account is not set up to make referrals on this project");

          // The same referral arriving twice (a retry after a lost reply) is a success, not a second referral.
          const same = await supabase.from("beneficiary_referrals").select("id, referred_to, reason, referral_date, status").eq("id", input.id).eq("beneficiary_id", subject.id).maybeSingle();
          if (same.error) throw same.error;
          if (same.data) {
            return { id: same.data.id, beneficiaryId: subject.id, referredTo: same.data.referred_to, reason: same.data.reason, referralDate: same.data.referral_date, status: same.data.status };
          }


          if (!REFERRAL_URGENCIES.some((item) => item.value === input.urgency)) throw apiError(400, "Choose how urgent the referral is");
          if (input.referralDate > tomorrow()) throw apiError(400, "The referral date cannot be in the future");
          const reason = input.reason || null;
          if (reason && setup.referralReasons.length && !setup.referralReasons.includes(reason)) throw apiError(400, "That reason is not one this project uses");
          const componentKey = input.componentKey || null;
          const { areas, areaRequired } = await referralAreas(supabase, setup.components, facts);
          if (!componentKey && areaRequired) throw apiError(400, "Choose the programme area this referral is for");
          if (componentKey && !areas.some((item) => item.key === componentKey)) {
            throw apiError(setup.components.some((item) => item.key === componentKey) ? 403 : 400, "That programme area is not available to your account on this project");
          }
          if (input.toFacilityId === subject.facility_id) throw apiError(400, "The person already belongs to that facility");
          const facility = await supabase
            .from("health_facilities")
            .select("id, name")
            .eq("id", input.toFacilityId)
            .eq("project_id", subject.project_id)
            .eq("is_active", true)
            .maybeSingle();
          if (facility.error) throw facility.error;
          if (!facility.data) throw apiError(400, "That facility is not registered on this project");
          const target = facility.data;

          const reply = (status: string) => ({
            id: input.id,
            beneficiaryId: subject.id,
            referredTo: target.name,
            reason,
            referralDate: input.referralDate,
            status,
          });

          const inserted = await supabase.from("beneficiary_referrals").insert({
            id: input.id,
            submission_uuid: input.id,
            beneficiary_id: subject.id,
            project_id: subject.project_id,
            component_key: componentKey,
            referred_to: target.name,
            to_facility_id: target.id,
            from_facility_id: subject.facility_id,
            urgency: input.urgency,
            clinical_summary: input.clinicalSummary || null,
            reason,
            referral_date: input.referralDate,
            status: setup.referralStatus,
            notes: input.notes || null,
            created_by: userId,
          });
          if (inserted.error && inserted.error.code !== "23505") throw inserted.error;
          if (!inserted.error) {
            // The record's history is best-effort, as on the web: it never blocks the referral.
            await supabase.from("beneficiary_audit").insert({
              beneficiary_id: subject.id,
              project_id: subject.project_id,
              action: "referral_created",
              new_value: target.name,
              actor_id: userId,
            });
          }
          return reply(setup.referralStatus);
        },
      }),
    ),
  },
});
