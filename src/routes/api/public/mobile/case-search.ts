import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { MAX_CASE_PHOTOS, photoBelongsTo } from "@/lib/api-schemas/mobile-photos";
import { AFFECTED_SIDES, CASE_CONDITIONS, CASE_STATUS_LABEL } from "@/lib/api-schemas/mobile-records";
import { loadRecordsAccess } from "@/lib/api-schemas/mobile-records.server";

const Choice = z.object({ value: z.string(), label: z.string() });
const PotentialCase = z.object({
  id: z.uuid(),
  fullName: z.string(),
  condition: z.string(),
  conditionLabel: z.string(),
  status: z.string(),
  statusLabel: z.string(),
  searchDate: z.string(),
  community: z.string().nullable(),
  facilityName: z.string().nullable(),
});

const conditionLabel = (value: string) => CASE_CONDITIONS.find((item) => item.value === value)?.label ?? value;
const tomorrow = () => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

export const Route = createFileRoute("/api/public/mobile/case-search")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getCaseSearch",
        summary: "What is needed to document CDD case search in one project, and the cases found most recently",
        input: z.object({ projectId: z.uuid() }),
        output: z.object({
          facilities: z.array(z.object({ id: z.uuid(), name: z.string() })),
          cdds: z.array(z.object({ id: z.uuid(), name: z.string(), facilityId: z.uuid() })),
          conditions: z.array(Choice),
          affectedSides: z.array(z.string()),
          cases: z.array(PotentialCase),
        }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const facts = await loadRecordsAccess(supabase, userId, input.projectId);
          if (!facts.access.caseSearch) throw apiError(403, "Your account is not set up for case search on this project");
          const facilityIds = facts.facilities.map((facility) => facility.id);
          const [cdds, cases] = await Promise.all([
            supabase
              .from("mmdp_cdds")
              .select("id, full_name, facility_id")
              .eq("project_id", input.projectId)
              .eq("is_active", true)
              .in("facility_id", facilityIds)
              .order("full_name", { ascending: true })
              .limit(1000),
            supabase
              .from("mmdp_potential_cases")
              .select("id, full_name, condition, status, search_date, community, facility_id")
              .eq("project_id", input.projectId)
              .order("created_at", { ascending: false })
              .order("id", { ascending: true })
              .limit(50),
          ]);
          if (cdds.error) throw cdds.error;
          if (cases.error) throw cases.error;
          const facilityName = new Map(facts.facilities.map((facility) => [facility.id, facility.name]));
          return {
            facilities: facts.facilities.map((facility) => ({ id: facility.id, name: facility.name })),
            cdds: cdds.data.map((cdd) => ({ id: cdd.id, name: cdd.full_name, facilityId: cdd.facility_id })),
            conditions: CASE_CONDITIONS.map((item) => ({ value: item.value, label: item.label })),
            affectedSides: [...AFFECTED_SIDES],
            cases: cases.data.map((row) => ({
              id: row.id,
              fullName: row.full_name,
              condition: row.condition,
              conditionLabel: conditionLabel(row.condition),
              status: row.status,
              statusLabel: CASE_STATUS_LABEL[row.status] ?? row.status,
              searchDate: row.search_date,
              community: row.community,
              facilityName: facilityName.get(row.facility_id) ?? null,
            })),
          };
        },
      }),
      apiPost({
        name: "recordPotentialCase",
        summary: "Document one potential case found during case search; sending the same id again is safe",
        input: z.object({
          /** Made on the phone when the case is saved, so a retry never documents it twice. */
          id: z.uuid(),
          projectId: z.uuid(),
          facilityId: z.uuid(),
          cddId: z.uuid().nullable().optional(),
          fullName: z.string().trim().min(1).max(200),
          sex: z.string().trim().max(20).nullable().optional(),
          age: z.number().int().min(0).max(130).nullable().optional(),
          phone: z.string().trim().max(40).nullable().optional(),
          community: z.string().trim().max(200).nullable().optional(),
          address: z.string().trim().max(500).nullable().optional(),
          condition: z.string().trim().min(1).max(60),
          affectedSide: z.string().trim().max(60).nullable().optional(),
          durationYears: z.number().min(0).max(120).nullable().optional(),
          acuteAttacksLastYear: z.number().int().min(0).max(365).nullable().optional(),
          searchDate: z.iso.date(),
          notes: z.string().trim().max(2000).nullable().optional(),
          latitude: z.number().min(-90).max(90).nullable().optional(),
          longitude: z.number().min(-180).max(180).nullable().optional(),
          /** Where the pictures were stored by `uploadRecordPhoto`: the affected area first. Older versions send none. */
          photos: z.array(z.string().max(300)).max(MAX_CASE_PHOTOS).optional(),
        }),
        output: z.object({ id: z.uuid(), fullName: z.string(), status: z.string(), statusLabel: z.string() }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const facts = await loadRecordsAccess(supabase, userId, input.projectId);
          if (!facts.access.caseSearch) throw apiError(403, "Your account is not set up for case search on this project");
          const facility = facts.facilities.find((item) => item.id === input.facilityId);
          if (!facility) throw apiError(403, "Your account cannot record at that facility");
          if (!CASE_CONDITIONS.some((item) => item.value === input.condition)) throw apiError(400, "Choose the condition found");
          if (input.searchDate > tomorrow()) throw apiError(400, "The date found cannot be in the future");
          const photos = input.photos ?? [];
          if (photos.some((path) => !photoBelongsTo(path, input.projectId, input.id))) throw apiError(400, "A picture does not belong to this case");

          const existing = await supabase.from("mmdp_potential_cases").select("id, full_name, status").eq("id", input.id).maybeSingle();
          if (existing.error) throw existing.error;
          const reply = (name: string, status: string) => ({ id: input.id, fullName: name, status, statusLabel: CASE_STATUS_LABEL[status] ?? status });
          if (existing.data) return reply(existing.data.full_name, existing.data.status);

          if (input.cddId) {
            const cdd = await supabase.from("mmdp_cdds").select("id").eq("id", input.cddId).eq("facility_id", facility.id).maybeSingle();
            if (cdd.error) throw cdd.error;
            if (!cdd.data) throw apiError(400, "That CDD is not registered under the chosen facility");
          }
          const moduleRow = await supabase
            .from("programme_modules")
            .select("id")
            .eq("project_id", input.projectId)
            .eq("is_active", true)
            .order("created_at", { ascending: true })
            .limit(1)
            .maybeSingle();
          if (moduleRow.error) throw moduleRow.error;

          const { error } = await supabase.from("mmdp_potential_cases").insert({
            id: input.id,
            submission_uuid: input.id,
            project_id: input.projectId,
            module_id: moduleRow.data?.id ?? null,
            facility_id: facility.id,
            cdd_id: input.cddId || null,
            full_name: input.fullName,
            sex: input.sex || null,
            age: input.age ?? null,
            phone: input.phone || null,
            state: facility.state,
            lga: facility.lga,
            ward: facility.ward,
            community: input.community || null,
            address: input.address || null,
            latitude: input.latitude ?? null,
            longitude: input.longitude ?? null,
            condition: input.condition,
            affected_side: input.affectedSide || null,
            duration_years: input.durationYears ?? null,
            acute_attacks_last_year: input.acuteAttacksLastYear ?? null,
            search_date: input.searchDate,
            notes: input.notes || null,
            photos,
          });
          if (error && error.code !== "23505") throw error;
          return reply(input.fullName, "pending");
        },
      }),
    ),
  },
});
