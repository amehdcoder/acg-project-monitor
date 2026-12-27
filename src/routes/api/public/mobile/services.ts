import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import type { Json } from "@/integrations/supabase/types";
import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { MobileService } from "@/lib/api-schemas/mobile";
import { loadRecordsAccess, loadRecordsSetup } from "@/lib/api-schemas/mobile-records.server";

export const Route = createFileRoute("/api/public/mobile/services")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "recordService",
        summary: "Record one service for a beneficiary; sending the same id again is safe",
        input: z.object({
          /** Made on the phone when the service is saved, so a retry never records it twice. */
          id: z.uuid(),
          beneficiaryId: z.uuid(),
          componentKey: z.string().trim().min(1).max(120),
          serviceName: z.string().trim().max(200).nullable().optional(),
          serviceDate: z.iso.date(),
          status: z.string().trim().min(1).max(60),
          result: z.string().trim().max(2000).nullable().optional(),
          answers: z.record(z.string(), z.unknown()).optional(),
        }),
        output: MobileService,
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const person = await supabase.from("beneficiaries").select("id, project_id, module_id").eq("id", input.beneficiaryId).maybeSingle();
          if (person.error) throw person.error;
          if (!person.data) throw apiError(404, "Record not found");
          const [setup, facts] = await Promise.all([
            loadRecordsSetup(supabase, person.data.project_id),
            loadRecordsAccess(supabase, userId, person.data.project_id),
          ]);
          if (!facts.access.recordService) throw apiError(403, "Your account is not set up to record services on this project");
          const component = setup.components.find((item) => item.key === input.componentKey);
          if (!component) throw apiError(400, "That programme area is not available on this project");
          if (facts.components && !facts.components.includes(component.key)) {
            throw apiError(403, "Your account is not set up to record services for that programme area");
          }
          if (setup.serviceStatuses.length && !setup.serviceStatuses.some((option) => option.value === input.status)) {
            throw apiError(400, "That service status is not available on this project");
          }
          if (input.serviceDate > new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)) {
            throw apiError(400, "The service date cannot be in the future");
          }
          const serviceName = input.serviceName || component.services[0] || component.label;

          const { error } = await supabase.from("beneficiary_services").insert({
            id: input.id,
            submission_uuid: input.id,
            beneficiary_id: person.data.id,
            module_id: person.data.module_id,
            project_id: person.data.project_id,
            component_key: component.key,
            service_name: serviceName,
            service_date: input.serviceDate,
            status: input.status,
            result: input.result || null,
            data: (input.answers ?? {}) as NonNullable<Json>,
            recorded_by: userId,
          });
          // The same service arriving twice (a retry after a lost reply) is a success, not a duplicate.
          if (error && error.code !== "23505") throw error;
          return {
            id: input.id,
            componentKey: component.key,
            componentLabel: component.label,
            serviceName,
            serviceDate: input.serviceDate,
            status: input.status,
            result: input.result || null,
          };
        },
      }),
    ),
  },
});
