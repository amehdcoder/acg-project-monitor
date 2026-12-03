/** Fields the import_microplan_excel RPC accepts (mirrors its allow-list). */
export const IMPORT_RPC_FIELDS = new Set([
  "state", "lga", "ward", "flhf_name", "community_name", "settlement_name", "year_of_microplanning",
  "population_source", "campaign_type", "flhf_incharge_name", "flhf_incharge_phone", "community_leader_name",
  "community_leader_phone", "settlement_mai_unguwa", "cdd_names", "cdd_phone_numbers", "cdd_from_community",
  "number_of_households", "estimated_total_population", "estimated_children_0_4", "estimated_children_5_14",
  "estimated_adults_15_plus", "trachoma_0_5_months", "trachoma_6m_6y", "trachoma_7_14y", "trachoma_15_plus",
  "community_distance_to_flhf_km", "settlement_distance_to_flhf_km", "terrain_type", "accessibility",
  "security_clearance", "community_latitude", "community_longitude", "flhf_latitude", "flhf_longitude",
  "settlement_latitude", "settlement_longitude", "notes",
]);
export const IMPORT_BATCH_SIZE = 250;

export interface ImportRowInput { action: "create" | "update"; matchId: string | null; key: string; data: Record<string, unknown> }

/** Builds RPC batches; new rows carry a stable `excel:<uuid>` key so a retried batch never duplicates. */
export function buildImportBatches(rows: ImportRowInput[], size = IMPORT_BATCH_SIZE): Record<string, unknown>[][] {
  const payload = rows.map((r) => {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(r.data)) if (IMPORT_RPC_FIELDS.has(k) && v !== undefined) clean[k] = v;
    if (r.action === "update") {
      if (!r.matchId) throw new Error("A matched record has no ID. Review the file again.");
      return { ...clean, id: r.matchId };
    }
    if (!/^excel:[0-9a-fA-F-]{36}$/.test(r.key)) throw new Error("A new row has no valid import reference.");
    return { ...clean, idempotency_key: r.key };
  });
  const out: Record<string, unknown>[][] = [];
  for (let i = 0; i < payload.length; i += size) out.push(payload.slice(i, i + size));
  return out;
}
