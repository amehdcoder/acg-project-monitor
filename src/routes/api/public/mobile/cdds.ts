import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { loadRecordsAccess } from "@/lib/api-schemas/mobile-records.server";
import { SEX_OPTIONS, TRAINING_STATUSES } from "@/lib/programmeModule/cddDefinition";

const tomorrow = () => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
const REFUSED = "Your account is not set up to register CDDs on this project";

export const Route = createFileRoute("/api/public/mobile/cdds")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getCddSetup",
        summary: "What the CDD registration form offers in one project: the facilities a CDD may be registered under and the form's choices",
        input: z.object({ projectId: z.uuid() }),
        output: z.object({
          /** Each facility carries its own State, LGA and Ward, which fill the form's blank levels. */
          facilities: z.array(z.object({ id: z.uuid(), name: z.string(), state: z.string().nullable(), lga: z.string().nullable(), ward: z.string().nullable() })),
          sexes: z.array(z.string()),
          trainingStatuses: z.array(z.object({ value: z.string(), label: z.string() })),
        }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const facts = await loadRecordsAccess(supabase, userId, input.projectId);
          if (!facts.access.registerCdd) throw apiError(403, REFUSED);
          return {
            facilities: facts.facilities.map((facility) => ({ id: facility.id, name: facility.name, state: facility.state, lga: facility.lga, ward: facility.ward })),
            sexes: [...SEX_OPTIONS],
            trainingStatuses: TRAINING_STATUSES.map((item) => ({ ...item })),
          };
        },
      }),
      apiPost({
        name: "registerCdd",
        summary: "Register a community-directed distributor under a health facility; sending the same id again is safe",
        input: z.object({
          /** Made on the phone when the CDD is saved, so a retry never registers them twice. */
          id: z.uuid(),
          projectId: z.uuid(),
          facilityId: z.uuid(),
          fullName: z.string().trim().min(1).max(200),
          cddCode: z.string().trim().max(60).nullable().optional(),
          sex: z.string().trim().max(20).nullable().optional(),
          phone: z.string().trim().max(40).nullable().optional(),
          supervisorName: z.string().trim().max(200).nullable().optional(),
          state: z.string().trim().max(120).nullable().optional(),
          lga: z.string().trim().max(120).nullable().optional(),
          ward: z.string().trim().max(120).nullable().optional(),
          community: z.string().trim().max(200).nullable().optional(),
          trainingStatus: z.string().trim().min(1).max(40),
          trainedOn: z.iso.date().nullable().optional(),
          notes: z.string().trim().max(2000).nullable().optional(),
          isActive: z.boolean(),
        }),
        output: z.object({ id: z.uuid(), fullName: z.string(), facilityName: z.string() }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const facts = await loadRecordsAccess(supabase, userId, input.projectId);
          if (!facts.access.registerCdd) throw apiError(403, REFUSED);
          const facility = facts.facilities.find((item) => item.id === input.facilityId);
          if (!facility) throw apiError(403, "Your account cannot record at that facility");
          if (!TRAINING_STATUSES.some((item) => item.value === input.trainingStatus)) throw apiError(400, "Choose the training status");
          if (input.sex && !SEX_OPTIONS.includes(input.sex)) throw apiError(400, "Choose the CDD's sex");
          if (input.trainedOn && input.trainedOn > tomorrow()) throw apiError(400, "The date trained cannot be in the future");

          const moduleRow = await supabase
            .from("programme_modules")
            .select("id")
            .eq("project_id", input.projectId)
            .eq("is_active", true)
            .order("created_at", { ascending: true })
            .limit(1)
            .maybeSingle();
          if (moduleRow.error) throw moduleRow.error;

          // The row the web's "Register a CDD" saves, written as the caller so the facility rules decide.
          const { error } = await supabase.from("mmdp_cdds").insert({
            id: input.id,
            project_id: input.projectId,
            module_id: moduleRow.data?.id ?? null,
            facility_id: facility.id,
            full_name: input.fullName,
            cdd_code: input.cddCode || null,
            sex: input.sex || null,
            phone: input.phone || null,
            state: input.state || null,
            lga: input.lga || null,
            ward: input.ward || null,
            community: input.community || null,
            trained_on: input.trainedOn || null,
            training_status: input.trainingStatus,
            supervisor_name: input.supervisorName || null,
            notes: input.notes || null,
            is_active: input.isActive,
          });
          // The same CDD arriving twice (a retry after a lost reply) is a success, not a duplicate.
          if (error && error.code !== "23505") throw error;
          return { id: input.id, fullName: input.fullName, facilityName: facility.name };
        },
      }),
    ),
  },
});
