import { describe, expect, it } from "vitest";

import { MicroplanProblem, microplanGroups, scopedPlaces, toMicroplanRow } from "./mobile-microplan";

const places = { Kano: { Dala: ["Gwammaja", "Kofar Ruwa"], Bichi: ["Badume"] }, Yobe: { Bade: ["Dagona"] } };
const base = { state: "Kano", lga: "Kano|Dala", ward: "Kano|Dala|Gwammaja", flhf_name: "Gwammaja PHC", community_name: "Unguwar Liman", year_of_microplanning: 2026 };

describe("places offered in the microplanning form", () => {
  it("offers every place when the project has no area limits", () => {
    expect(scopedPlaces(places, { states: [], lgas: [], wards: [] })).toEqual(places);
  });

  it("keeps only the project's States, LGAs and Wards", () => {
    expect(Object.keys(scopedPlaces(places, { states: ["Yobe"], lgas: [], wards: [] }))).toEqual(["Yobe"]);
    expect(scopedPlaces(places, { states: ["Kano"], lgas: ["Kano|Dala"], wards: ["Kano|Dala|Kofar Ruwa"] })).toEqual({ Kano: { Dala: ["Kofar Ruwa"] } });
  });
});

describe("a microplanning entry sent from the phone", () => {
  it("needs State, LGA, Ward, FLHF and Community, as on the web", () => {
    for (const key of ["state", "lga", "ward", "flhf_name", "community_name"]) {
      expect(() => toMicroplanRow({ ...base, [key]: " " })).toThrow(MicroplanProblem);
    }
    const row = toMicroplanRow(base);
    expect([row.state, row.lga, row.ward, row.flhf_name, row.community_name]).toEqual(["Kano", "Dala", "Gwammaja", "Gwammaja PHC", "Unguwar Liman"]);
    expect(row.campaign_type).toBe("ntd");
  });

  it("refuses an LGA or Ward left over from another State", () => {
    expect(() => toMicroplanRow({ ...base, state: "Yobe" })).toThrow(/does not belong/);
    expect(() => toMicroplanRow({ ...base, ward: "Kano|Bichi|Badume" })).toThrow(/does not belong/);
  });

  it("accepts only 10-digit account numbers", () => {
    expect(() => toMicroplanRow({ ...base, flhf_account_number: "12345" })).toThrow(/10 digits/);
    expect(() => toMicroplanRow({ ...base, cdd1_name: "Aisha", cdd1_account_number: "0000000000" })).toThrow(/only zeros/);
    expect(toMicroplanRow({ ...base, flhf_account_number: "0123456789" }).flhf_account_number).toBe("0123456789");
  });

  it("totals the population from the age groups, and from the trachoma groups when those are recorded", () => {
    const ages = { estimated_children_0_4: 800, estimated_children_5_14: 1200, estimated_adults_15_plus: 3000, estimated_total_population: 1 };
    expect(toMicroplanRow({ ...base, ...ages }).estimated_total_population).toBe(5000);
    const trachoma = { trachoma_enabled: "yes", trachoma_0_5_months: 150, trachoma_6m_6y: 900, trachoma_7_14y: 1100, trachoma_15_plus: 2800 };
    expect(toMicroplanRow({ ...base, ...ages, ...trachoma }).estimated_total_population).toBe(4950);
    expect(toMicroplanRow({ ...base, estimated_total_population: 420 }).estimated_total_population).toBe(420);
    // Trachoma figures typed and then switched off are not kept.
    expect(toMicroplanRow({ ...base, ...trachoma, trachoma_enabled: "no" }).trachoma_6m_6y).toBeNull();
  });

  it("keeps each CDD the collector added and fills the summary columns from them", () => {
    const row = toMicroplanRow({
      ...base,
      cdd_from_community: "yes",
      cdd1_name: "Aisha Musa",
      cdd1_phone: "08030000001",
      cdd1_account_number: "0123456789",
      cdd1_bank: "Access Bank",
      cdd_more: "yes",
      cdd2_name: "Bello Sani",
      cdd3_name: "Never added",
    });
    expect(row.cdd_details.map((cdd) => cdd.name)).toEqual(["Aisha Musa", "Bello Sani"]);
    expect(row.cdd_names).toBe("Aisha Musa, Bello Sani");
    expect(row.cdd_account_number).toBe("0123456789");
    expect(row.cdd_from_community).toBe(true);
  });

  it("works out the distance to the facility from the two GPS points", () => {
    const row = toMicroplanRow({ ...base, flhf_gps: { lat: 12, lng: 8.5, accuracy: 6 }, community_gps: { lat: 12.1, lng: 8.5, accuracy: 9 }, community_distance_to_flhf_km: 99 });
    expect(row.community_distance_to_flhf_km).toBeCloseTo(11.1, 1);
    expect(row.community_gps_accuracy).toBe(9);
    expect(() => toMicroplanRow({ ...base, community_gps: { lat: 200, lng: 8 } })).toThrow(/valid position/);
  });

  it("refuses counts that are not whole numbers of zero or more", () => {
    expect(() => toMicroplanRow({ ...base, number_of_households: -1 })).toThrow(MicroplanProblem);
    expect(() => toMicroplanRow({ ...base, pwd_visual: 1.5 })).toThrow(MicroplanProblem);
  });

  it("asks for the same sections as the web form, in its order", () => {
    expect(microplanGroups().map((group) => group.id)).toEqual(["campaign", "admin", "flhf", "community", "settlement", "terrain", "population", "disability", "trachoma", "cdd", "notes"]);
  });
});
