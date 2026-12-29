import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import type { Json } from "@/integrations/supabase/types";
import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { MobileService } from "@/lib/api-schemas/mobile";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import {
  consentProblem,
  DOCUMENT_BUCKET,
  documentAccepted,
  DocumentAttachment,
  documentBelongsTo,
  DocumentConsent,
  documentData,
  MAX_DOCUMENT_FILES,
} from "@/lib/api-schemas/mobile-documents";
import { loadRecordsAccess, loadRecordsSetup } from "@/lib/api-schemas/mobile-records.server";
import { DOCUMENT_SERVICES, isDocumentsComponent } from "@/lib/programmeModule/documentsDefinition";

export const Route = createFileRoute("/api/public/mobile/documents/")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "recordDocument",
        summary: "Save a person's documents with the signed informed-consent acknowledgement, once their files are stored; sending the same id again is safe",
        input: z.object({
          /** Made on the phone when the document is saved, so a retry never records it twice. */
          id: z.uuid(),
          beneficiaryId: z.uuid(),
          componentKey: z.string().trim().min(1).max(120),
          /** The document type. */
          serviceName: z.string().trim().min(1).max(200),
          /** The date the documents were obtained. */
          serviceDate: z.iso.date(),
          attachments: z.array(DocumentAttachment).min(1).max(MAX_DOCUMENT_FILES),
          consent: DocumentConsent,
          notes: z.string().trim().max(2000).nullable().optional(),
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
          if (!component || !isDocumentsComponent(component)) throw apiError(400, "Documents is not available on this project");
          if (facts.components && !facts.components.includes(component.key)) {
            throw apiError(403, "Your account is not set up to record services for that programme area");
          }
          const services = component.services.length ? component.services : DOCUMENT_SERVICES;
          if (!services.includes(input.serviceName)) throw apiError(400, "That document type is not available on this project");
          if (input.serviceDate > new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)) {
            throw apiError(400, "The date obtained cannot be in the future");
          }
          const incomplete = consentProblem(input.consent);
          if (incomplete) throw apiError(400, incomplete);

          const reply = { id: input.id, componentKey: component.key, componentLabel: component.label, serviceName: input.serviceName, serviceDate: input.serviceDate, status: "on_track", result: null };
          const existing = await supabase.from("beneficiary_services").select("id").eq("id", input.id).maybeSingle();
          if (existing.error) throw existing.error;
          if (existing.data) return reply;

          // Every file must be one stored for this very person, of a kind the document type takes.
          const folder = `${person.data.project_id}/${person.data.id}`.toLowerCase();
          for (const file of input.attachments) {
            if (!documentBelongsTo(file.path, person.data.project_id, person.data.id)) throw apiError(400, "A file does not belong to this person's record");
            if (!documentAccepted(input.serviceName, file.mime, file.name)) throw apiError(400, `${file.name} is not a kind of file ${input.serviceName} takes`);
            const name = file.path.slice(folder.length + 1);
            const kept = await supabase.storage.from(DOCUMENT_BUCKET).list(folder, { search: name, limit: 5 });
            if (kept.error) throw kept.error;
            if (!kept.data.some((item) => item.name === name)) throw apiError(400, `${file.name} has not been stored yet`);
          }

          // The row the web form saves: no result or outcome and no follow-up, the files and the signed consent.
          const { error } = await supabase.from("beneficiary_services").insert({
            id: input.id,
            submission_uuid: input.id,
            beneficiary_id: person.data.id,
            module_id: person.data.module_id,
            project_id: person.data.project_id,
            component_key: component.key,
            service_name: input.serviceName,
            service_date: input.serviceDate,
            status: "on_track",
            result: null,
            data: documentData(input.attachments, input.consent, input.notes, userId) as NonNullable<Json>,
            recorded_by: userId,
          });
          if (error && error.code !== "23505") throw error;
          // The record's history notes the document, as on the web; the history never holds a save back.
          if (!error) {
            await supabase.from("beneficiary_audit").insert({
              beneficiary_id: person.data.id,
              project_id: person.data.project_id,
              action: "document_recorded",
              field_name: component.key,
              new_value: input.serviceName,
              actor_id: userId,
            });
          }
          return reply;
        },
      }),
    ),
  },
});
