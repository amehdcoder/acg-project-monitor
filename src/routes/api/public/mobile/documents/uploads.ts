import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { DOCUMENT_BUCKET, documentExtension, documentPath, MAX_DOCUMENT_BYTES } from "@/lib/api-schemas/mobile-documents";
import { loadRecordsAccess } from "@/lib/api-schemas/mobile-records.server";

export const Route = createFileRoute("/api/public/mobile/documents/uploads")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "startDocumentUpload",
        summary: "Where to send one file for a person's Documents record; asking again for the same file is safe",
        input: z.object({
          beneficiaryId: z.uuid(),
          /** Made on the phone when the file is attached, so a retry never stores it twice. */
          fileId: z.uuid(),
          name: z.string().trim().min(1).max(200),
          mime: z.string().trim().min(3).max(120),
          size: z.number().int().min(1).max(MAX_DOCUMENT_BYTES),
        }),
        output: z.object({
          path: z.string(),
          /** Send the file's bytes here with PUT. Null when the file is already stored. */
          uploadUrl: z.string().nullable(),
        }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const person = await supabase.from("beneficiaries").select("id, project_id").eq("id", input.beneficiaryId).maybeSingle();
          if (person.error) throw person.error;
          if (!person.data) throw apiError(404, "Record not found");
          const facts = await loadRecordsAccess(supabase, userId, person.data.project_id);
          if (!facts.access.recordService) throw apiError(403, "Your account is not set up to record services on this project");
          const path = documentPath(person.data.project_id, person.data.id, input.fileId, documentExtension(input.name, input.mime));
          const folder = path.slice(0, path.lastIndexOf("/"));
          const file = path.slice(path.lastIndexOf("/") + 1);
          // Read and signed as the caller, so the storage rules for this project decide, exactly as for the web app.
          const kept = await supabase.storage.from(DOCUMENT_BUCKET).list(folder, { search: file, limit: 5 });
          if (kept.error) throw kept.error;
          if (kept.data.some((item) => item.name === file)) return { path, uploadUrl: null };
          const signed = await supabase.storage.from(DOCUMENT_BUCKET).createSignedUploadUrl(path);
          if (signed.error) {
            const status = String((signed.error as { statusCode?: unknown; status?: unknown }).statusCode ?? (signed.error as { status?: unknown }).status ?? "");
            if (status === "409" || /already exists|duplicate/i.test(signed.error.message)) return { path, uploadUrl: null };
            if (status === "403" || /row-level security|not authorized|unauthorized/i.test(signed.error.message)) {
              throw apiError(403, "Your account cannot store files for this person");
            }
            throw signed.error;
          }
          return { path, uploadUrl: signed.data.signedUrl };
        },
      }),
    ),
  },
});
