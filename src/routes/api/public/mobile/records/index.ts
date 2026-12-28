import { photoBelongsTo } from "@/lib/api-schemas/mobile-photos";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import type { Json } from "@/integrations/supabase/types";
import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { MobileBeneficiarySummary, placeOf, toIso } from "@/lib/api-schemas/mobile";
import { loadRecordsAccess, loadRecordsSetup, registrationFacilities } from "@/lib/api-schemas/mobile-records.server";

const PAGE = 30;
const COLUMNS = "id, case_id, full_name, status, risk_level, village, ward, lga, state, next_follow_up_date, updated_at";

type Row = {
  id: string;
  case_id: string;
  full_name: string;
  status: string;
  risk_level: string | null;
  village: string | null;
  ward: string | null;
  lga: string | null;
  state: string | null;
  next_follow_up_date: string | null;
  updated_at: string;
};

const toSummary = (row: Row) => ({
  id: row.id,
  caseId: row.case_id,
  fullName: row.full_name,
  status: row.status,
  riskLevel: row.risk_level,
  place: placeOf(row),
  nextFollowUpDate: row.next_follow_up_date,
  updatedAt: toIso(row.updated_at),
});

const answerText = (answers: Record<string, unknown>, key: string): string | null => {
  const value = answers[key];
  return typeof value === "string" && value.trim() ? value.trim() : null;
};

export const Route = createFileRoute("/api/public/mobile/records/")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listBeneficiaries",
        summary: "One page of a project's beneficiary records the caller may see, newest change first",
        input: z.object({
          projectId: z.uuid(),
          search: z.string().trim().max(80).optional(),
          /** Rows already received; the next page starts after them. */
          offset: z.number().int().min(0).max(100000).optional(),
        }),
        output: z.object({ records: z.array(MobileBeneficiarySummary), nextOffset: z.number().nullable() }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          // The team permission and a hidden Records page are refused here, not only left out of the phone's screen.
          const facts = await loadRecordsAccess(supabase, userId, input.projectId);
          if (!facts.access.viewRecords) throw apiError(403, "Your account is not set up to see records on this project");
          const offset = input.offset ?? 0;
          let query = supabase.from("beneficiaries").select(COLUMNS).eq("project_id", input.projectId);
          // Commas and brackets would be read as filter syntax, so they are dropped from the search text.
          const search = (input.search ?? "").replace(/[,()%*\\]/g, " ").trim();
          if (search) query = query.or(`full_name.ilike.%${search}%,case_id.ilike.%${search}%`);
          const { data, error } = await query
            .order("updated_at", { ascending: false })
            .order("id", { ascending: true })
            .range(offset, offset + PAGE - 1);
          if (error) throw error;
          return {
            records: data.map(toSummary),
            nextOffset: data.length === PAGE ? offset + data.length : null,
          };
        },
      }),
      apiPost({
        name: "registerBeneficiary",
        summary: "Register one beneficiary; sending the same id again is safe",
        input: z.object({
          projectId: z.uuid(),
          /** Made on the phone when the registration is completed, so a retry never registers the person twice. */
          id: z.uuid(),
          answers: z.record(z.string(), z.unknown()),
          /** The facility the person is registered at. Older versions of the app send none. */
          facilityId: z.uuid().nullable().optional(),
          /** Where the patient photograph was stored by `uploadRecordPhoto`. Older versions of the app send none. */
          photoPath: z.string().max(300).nullable().optional(),
        }),
        output: MobileBeneficiarySummary,
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const existing = await supabase.from("beneficiaries").select(COLUMNS).eq("id", input.id).maybeSingle();
          if (existing.data) return toSummary(existing.data);

          const [setup, facts] = await Promise.all([loadRecordsSetup(supabase, input.projectId), loadRecordsAccess(supabase, userId, input.projectId)]);
          if (!facts.access.register) throw apiError(403, "Your account is not set up to register people on this project");
          const fullName = answerText(input.answers, "full_name");
          if (!fullName) throw apiError(400, "The beneficiary's full name is required");
          if (input.photoPath && !photoBelongsTo(input.photoPath, input.projectId, input.id)) {
            throw apiError(400, "The patient photograph does not belong to this registration");
          }
          const places = registrationFacilities(facts);
          let facilityId = input.facilityId ?? null;
          if (facilityId && !places.facilities.some((facility) => facility.id === facilityId)) {
            throw apiError(403, "Your account cannot register people at that facility");
          }
          if (!facilityId && places.facilityRequired) {
            // Someone who manages one facility registers there; with several, the phone asks which.
            const only = places.facilities.length === 1 ? places.facilities[0] : undefined;
            if (!only) throw apiError(places.facilities.length ? 400 : 403, places.facilities.length ? "Choose the health facility this person is registered at" : "Your account has no facility to register people at");
            facilityId = only.id;
          }
          // Named with both arguments, as the web app calls it: the case number carries the facility's code.
          const caseId = await supabase.rpc("next_beneficiary_case_id", { _module_id: setup.moduleId, _facility_id: facilityId } as never);
          if (caseId.error) throw caseId.error;
          if (!caseId.data) throw apiError(500, "A case number could not be issued");

          const [lat, lng] = (answerText(input.answers, "gps") ?? "").split(",").map((part) => Number.parseFloat(part.trim()));
          // Do not read back in the INSERT: the facility SELECT guard looks up
          // the beneficiary and cannot see a row created by that same statement.
          const { error } = await supabase
            .from("beneficiaries")
            .insert({
              id: input.id,
              submission_uuid: input.id,
              module_id: setup.moduleId,
              project_id: setup.projectId,
              facility_id: facilityId,
              case_id: caseId.data as unknown as string,
              full_name: fullName,
              profile: input.answers as NonNullable<Json>,
              photo_url: input.photoPath || null,
              status: setup.statuses[0]?.value ?? "active",
              latitude: Number.isFinite(lat) ? (lat as number) : null,
              longitude: Number.isFinite(lng) ? (lng as number) : null,
              state: answerText(input.answers, "state"),
              lga: answerText(input.answers, "lga"),
              ward: answerText(input.answers, "ward"),
              village: answerText(input.answers, "village"),
              created_by: userId,
            });
          if (error) throw error;
          const { data, error: readError } = await supabase.from("beneficiaries").select(COLUMNS).eq("id", input.id).single();
          if (readError) throw readError;
          return toSummary(data);
        },
      }),
    ),
  },
});
