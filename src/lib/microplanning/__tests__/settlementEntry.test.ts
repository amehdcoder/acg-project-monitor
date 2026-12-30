import { describe, expect, it } from "vitest";

import { blankSettlementUnit, resizeSettlementUnits, settlementEntries, settlementProblem, settlementTotals, SETTLEMENT_MAX, type SettlementUnit } from "../settlementEntry";

let next = 0;
const ids = new Map<string, string>();
const newId = (slot: string) => ids.get(slot) ?? (ids.set(slot, `id-${++next}`), ids.get(slot)!);
const settlementRows = (base: typeof community, units: SettlementUnit[]) => settlementEntries(base, units, newId).slice(1);

const unit = (patch: Partial<SettlementUnit>): SettlementUnit => ({ ...blankSettlementUnit(), ...patch });
const cdd = (name: string) => ({ name, phone: "", account_name: "", account_number: "", bank: "" });
const community = {
  state: "Kano",
  lga: "Dala",
  ward: "Gwammaja",
  flhf_name: "Clinic",
  community_name: "Unguwar Liman",
  flhf_latitude: 12.0,
  flhf_longitude: 8.5,
  // The community's own figures, entered before it was said to have settlements: never saved.
  estimated_total_population: 9999,
  terrain_type: "hilly",
  settlement_name: "Old",
  cdd_details: [cdd("Community CDD")],
  cdd_from_community: true,
};
const gabas = unit({ settlement_name: " Gidan Gabas ", settlement_latitude: 12.01, settlement_longitude: 8.5, terrain_type: "flat", estimated_children_0_4: 10, estimated_children_5_14: 20, estimated_adults_15_plus: 30, number_of_households: 12, pwd_visual: 2, pwd_hearing: 1, has_cdd: true, cdd_details: [cdd("Aisha"), cdd("Bala")], cdd_from_community: true });
const yamma = unit({ settlement_name: "Gidan Yamma", settlement_latitude: 12.02, settlement_longitude: 8.5, estimated_total_population: 400, accessibility: "hard_to_reach", cdd_details: [cdd("Not kept")] });

describe("a community recorded by its settlements on the web", () => {
  it("adds as many blank settlements as the number entered, and never more than the most allowed", () => {
    expect(resizeSettlementUnits([], 3)).toHaveLength(3);
    expect(resizeSettlementUnits([gabas, yamma], 1)).toEqual([gabas]);
    expect(resizeSettlementUnits([gabas], 4)[0]).toBe(gabas);
    expect(resizeSettlementUnits([], 500)).toHaveLength(SETTLEMENT_MAX);
  });

  it("saves one entry per settlement with the community's details and only that settlement's figures", () => {
    const rows = settlementRows(community, [gabas, yamma]);
    expect(rows.map((row) => [row.community_name, row.settlement_name])).toEqual([
      ["Unguwar Liman", "Gidan Gabas"],
      ["Unguwar Liman", "Gidan Yamma"],
    ]);
    expect(rows.map((row) => row.estimated_total_population)).toEqual([60, 400]);
    expect(rows.map((row) => row.terrain_type)).toEqual(["flat", ""]);
    expect(rows.map((row) => row.pwd_total)).toEqual([3, null]);
    expect(rows.map((row) => row.cdd_details.map((item) => item.name))).toEqual([["Aisha", "Bala"], []]);
    expect(rows.map((row) => row.cdd_from_community)).toEqual([true, false]);
    expect(rows[0]?.settlement_distance_to_flhf_km).toBeGreaterThan(1);
    expect(rows[0]?.community_distance_to_flhf_km).toBe(rows[0]?.settlement_distance_to_flhf_km);
  });

  it("keeps the community's own entry first, without figures, and marks every entry as the dashboard reads them", () => {
    next = 0;
    ids.clear();
    const [own, first, second] = settlementEntries(community, [gabas, yamma], newId);
    expect([own?.id, first?.id, second?.id]).toEqual(["id-1", "id-2", "id-3"]);
    expect([own?.settlement_name, own?.estimated_total_population, own?.terrain_type, own?.cdd_details, own?.cdd_from_community]).toEqual(["", null, "", [], false]);
    expect(own?.ame_microplan).toEqual({ kind: "community", community_key: "id-1", measure_scope: "settlement_rollup" });
    expect(settlementEntries(community, [gabas, yamma], newId).map((entry) => entry.id)).toEqual(["id-1", "id-2", "id-3"]);
    expect(second?.ame_microplan).toEqual({ kind: "settlement", community_key: "id-1", measure_scope: "settlement", settlement_index: 1 });
  });

  it("totals the settlements for the community without counting anyone twice", () => {
    expect(settlementTotals([gabas, yamma])).toEqual({ population: 460, households: 12, disability: 3, cdds: 2 });
  });

  it("uses the trachoma age groups for the total only when they are switched on", () => {
    const ages = { estimated_adults_15_plus: 50, trachoma_6m_6y: 70, trachoma_15_plus: 30 };
    expect(settlementRows(community, [unit({ settlement_name: "A", ...ages, trachoma_enabled: true })])[0]?.estimated_total_population).toBe(100);
    const off = settlementRows(community, [unit({ settlement_name: "A", ...ages })])[0];
    expect([off?.estimated_total_population, off?.trachoma_6m_6y]).toEqual([50, null]);
  });

  it("needs a name of its own for every settlement, whole figures, a full GPS pair and a named CDD", () => {
    expect(settlementProblem([gabas, yamma])).toBeNull();
    expect(settlementProblem([])?.message).toMatch(/how many settlements/);
    expect(settlementProblem([gabas, unit({})])).toEqual({ index: 1, message: "Settlement 2: enter the settlement's name." });
    expect(settlementProblem([gabas, unit({ settlement_name: "gidan gabas" })])?.message).toMatch(/same name as settlement 1/);
    const at = { settlement_name: "A", settlement_latitude: 12, settlement_longitude: 8 };
    expect(settlementProblem([unit({ ...at, estimated_children_0_4: 1.5 })])?.message).toMatch(/whole numbers/);
    expect(settlementProblem([unit({ settlement_name: "A", settlement_latitude: 12 })])?.message).toMatch(/capture its GPS/);
    expect(settlementProblem([unit({ ...at, estimated_total_population: 5, pwd_total: 6 })])?.message).toMatch(/more persons with disability/);
    expect(settlementProblem([unit({ ...at, has_cdd: true })])?.message).toMatch(/add its CDD/);
    expect(settlementProblem([unit({ ...at, has_cdd: true, cdd_details: [{ ...cdd("Aisha"), account_number: "123" }] })])?.message).toMatch(/Settlement 1 \(A\).*10 digits/);
  });
});

describe("settlement entries sent from a device that joined by project code", () => {
  it("pass the device intake's own checks, the community first and each settlement with its mark", async () => {
    const { validatedMicroplan } = await import("../../../../supabase/functions/_shared/microplanDeviceValidation");
    const uuid = (n: number) => `1234567${n}-1234-4234-8234-123456789abc`;
    const made = new Map<string, string>();
    const idOf = (slot: string) => made.get(slot) ?? (made.set(slot, uuid(made.size)), made.get(slot)!);
    const base = { state: "Kano", lga: "Dala", ward: "Gwammaja", flhf_name: "Clinic", community_name: "Village", year_of_microplanning: 2026, community_latitude: 12, community_longitude: 8.5, flhf_latitude: 12, flhf_longitude: 8.5, flhf_account_name: "", flhf_account_number: "", flhf_bank: "", notes: "" };
    const rows = settlementEntries(base, [gabas, yamma], idOf).map((row) => validatedMicroplan(row.id, row, {}));
    expect(rows.map((row) => [row["settlement_name"], row["estimated_total_population"], (row["extra_metadata"] as { ame_microplan: { kind: string } }).ame_microplan.kind])).toEqual([
      ["", null, "community"],
      ["Gidan Gabas", 60, "settlement"],
      ["Gidan Yamma", 400, "settlement"],
    ]);
    expect((rows[1]?.["cdd_details"] as unknown[]).length).toBe(2);
  });
});

describe("a community saved by its settlements, as the dashboard reads it", () => {
  it("counts each settlement once, sums only their figures and draws each at its own GPS", async () => {
    const { countSettlementUnits } = await import("../settlementUnits");
    const { normalizeMicroplanEntry } = await import("../normalizeEntry");
    const { entryPoint } = await import("../heatmaps");
    const made = new Map<string, string>();
    const idOf = (slot: string) => made.get(slot) ?? (made.set(slot, `row-${made.size}`), made.get(slot)!);
    const rows = settlementEntries({ ...community, community_latitude: 12.0, community_longitude: 8.4, project_id: "p1" }, [gabas, yamma], idOf).map(({ ame_microplan, ...row }) =>
      normalizeMicroplanEntry({ ...row, extra_metadata: { ame_microplan } }),
    );
    expect(countSettlementUnits(rows)).toMatchObject({ uniqueSettlements: 2, communities: 1, communitiesWithoutSettlements: 0, total: 2 });
    expect(rows.reduce((total, row) => total + Number(row.estimated_total_population ?? 0), 0)).toBe(460);
    expect(rows.reduce((total, row) => total + Number(row.pwd_total ?? 0), 0)).toBe(3);
    expect(rows.map((row) => entryPoint(row))).toEqual([[12.0, 8.4], [12.01, 8.5], [12.02, 8.5]]);
  });
});
