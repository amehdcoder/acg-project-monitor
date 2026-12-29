import { forgetPictures, inlinePictures } from "@/lib/api-schemas/mobile-pictures.server";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import type { Json } from "@/integrations/supabase/types";
import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { MobileService } from "@/lib/api-schemas/mobile";
import { screenerForService, screenerRecord } from "@/lib/api-schemas/mobile-mental";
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
          const person = await supabase.from("beneficiaries").select("id, project_id, module_id, case_id, full_name").eq("id", input.beneficiaryId).maybeSingle();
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
          if (input.serviceDate > new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)) {
            throw apiError(400, "The service date cannot be in the future");
          }
          // A service question that asks for a picture holds the image itself, as on the web.
          const pictures = await inlinePictures(supabase, userId, input.answers ?? {});
          if (pictures.ids.length) input.answers = pictures.answers;
          const serviceName = input.serviceName || component.services[0] || component.label;
          // GAD-7 and PHQ-9 are scored here, from the answers, exactly as the web app stores them.
          const screener = input.answers?.["form_code"] === screenerForService(serviceName) ? screenerForService(serviceName) : null;
          const screened = screener ? screenerRecord(screener, input.answers?.["responses"]) : null;
          if (screener && !screened) throw apiError(400, "Answer every question before the assessment is saved");
          if (!screened && setup.serviceStatuses.length && !setup.serviceStatuses.some((option) => option.value === input.status)) {
            throw apiError(400, "That service status is not available on this project");
          }
          const status = screened?.status ?? input.status;
          // The result or outcome the person wrote after the questions follows the score the answers give.
          const given = input.answers?.["outcome_note"];
          const note = screened && typeof given === "string" ? given.trim().slice(0, 500) : "";
          const result = screened ? (note ? `${screened.result}. ${note}` : screened.result) : input.result || null;
          const data = screened
            ? { ...screened.data, ...(note ? { outcome_note: note } : {}), patient: { case_id: person.data.case_id, full_name: person.data.full_name } }
            : (input.answers ?? {});

          const { error } = await supabase.from("beneficiary_services").insert({
            id: input.id,
            submission_uuid: input.id,
            beneficiary_id: person.data.id,
            module_id: person.data.module_id,
            project_id: person.data.project_id,
            component_key: component.key,
            service_name: serviceName,
            service_date: input.serviceDate,
            status,
            result,
            data: data as NonNullable<Json>,
            recorded_by: userId,
          });
          // The same service arriving twice (a retry after a lost reply) is a success, not a duplicate.
          if (error && error.code !== "23505") throw error;
          await forgetPictures(supabase, userId, pictures.ids);
          return {
            id: input.id,
            componentKey: component.key,
            componentLabel: component.label,
            serviceName,
            serviceDate: input.serviceDate,
            status,
            result,
          };
        },
      }),
    ),
  },
});
