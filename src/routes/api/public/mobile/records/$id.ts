import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { MobileBeneficiarySummary, MobileService, placeOf, toIso } from "@/lib/api-schemas/mobile";
import { MobileFollowUp, MobileReferral, outcomeLabel } from "@/lib/api-schemas/mobile-records";
import { loadRecordsAccess, loadRecordsSetup, readableValue } from "@/lib/api-schemas/mobile-records.server";


export const Route = createFileRoute("/api/public/mobile/records/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getBeneficiary",
        summary: "One beneficiary record with its details, services and referrals",
        input: z.object({ id: z.uuid() }),
        output: MobileBeneficiarySummary.extend({
          projectId: z.uuid(),
          /** The facility the person belongs to, so a referral never offers it. Absent from older servers. */
          facilityId: z.uuid().nullable().optional(),
          details: z.array(z.object({ section: z.string(), fields: z.array(z.object({ label: z.string(), value: z.string() })) })),
          services: z.array(MobileService),
          referrals: z.array(MobileReferral),
          /** Follow-up visits, newest first. Absent from older servers. */
          followUps: z.array(MobileFollowUp).optional(),
        }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const { data: row, error } = await supabase
            .from("beneficiaries")
            .select(
              "id, project_id, case_id, full_name, status, risk_level, village, ward, lga, state, next_follow_up_date, updated_at, profile, facility_id",
            )
            .eq("id", input.id)
            .maybeSingle();
          if (error) throw error;
          if (!row) throw apiError(404, "Record not found");
          // A person on a follow-up list may open the people on it even where the register itself is hidden.
          const facts = await loadRecordsAccess(supabase, userId, row.project_id);
          if (!facts.access.viewRecords && !facts.access.workLists) throw apiError(403, "Your account is not set up to see records on this project");

          const [setup, services, referrals, visits] = await Promise.all([
            loadRecordsSetup(supabase, row.project_id),
            supabase
              .from("beneficiary_services")
              .select("id, component_key, service_name, service_date, status, result, created_at")
              .eq("beneficiary_id", row.id)
              .order("service_date", { ascending: false })
              .order("created_at", { ascending: false })
              .limit(200),
            supabase
              .from("beneficiary_referrals")
              .select("id, referred_to, reason, referral_date, status")
              .eq("beneficiary_id", row.id)
              .order("referral_date", { ascending: false })
              .limit(100),
            supabase
              .from("beneficiary_home_visits")
              .select("id, status, outcome, outcome_notes, action_taken, visited_on, visitor_name, next_appointment_date, due_date, created_at")
              .eq("beneficiary_id", row.id)
              .neq("status", "cancelled")
              .order("created_at", { ascending: false })
              .limit(100),
          ]);
          if (visits.error) throw visits.error;
          if (services.error) throw services.error;
          if (referrals.error) throw referrals.error;

          const profile = (row.profile && typeof row.profile === "object" && !Array.isArray(row.profile) ? row.profile : {}) as Record<
            string,
            unknown
          >;
          const details = setup.sections
            .map((section) => ({
              section: section.label,
              fields: section.questions.flatMap((question) => {
                const stored = profile[question.name ?? question.id];
                const chosen = question.options.find((option) => option.value === stored);
                const value = chosen?.label ?? readableValue(stored);
                return value && question.type !== "note" ? [{ label: question.label, value }] : [];
              }),
            }))
            .filter((section) => section.fields.length > 0);
          const componentLabel = new Map(setup.components.map((component) => [component.key, component.label]));

          return {
            id: row.id,
            projectId: row.project_id,
            facilityId: row.facility_id,
            caseId: row.case_id,
            fullName: row.full_name,
            status: row.status,
            riskLevel: row.risk_level,
            place: placeOf(row),
            nextFollowUpDate: row.next_follow_up_date,
            updatedAt: toIso(row.updated_at),
            details,
            services: services.data.map((service) => ({
              id: service.id,
              componentKey: service.component_key,
              componentLabel: componentLabel.get(service.component_key) ?? service.component_key,
              serviceName: service.service_name,
              serviceDate: service.service_date,
              status: service.status,
              result: service.result,
            })),
            followUps: visits.data.map((visit) => ({
              id: visit.id,
              visitedOn: visit.visited_on,
              outcome: visit.outcome,
              outcomeLabel: visit.outcome ? outcomeLabel(visit.outcome) : "Awaiting report",
              visitorName: visit.visitor_name,
              nextAppointmentDate: visit.next_appointment_date,
              notes: [visit.action_taken, visit.outcome_notes].filter(Boolean).join(" — ") || null,
              open: visit.status !== "completed",
              dueDate: visit.due_date,
            })),
            referrals: referrals.data.map((referral) => ({
              id: referral.id,
              referredTo: referral.referred_to,
              reason: referral.reason,
              referralDate: referral.referral_date,
              status: referral.status,
            })),
          };
        },
      }),
    ),
  },
});
