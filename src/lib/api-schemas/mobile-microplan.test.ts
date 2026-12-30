import { describe, expect, it } from "vitest";

import { MobileFormDesign, MobileGroup } from "./mobile";
import { MICROPLAN_CDD_MAX, MICROPLAN_FORM_NAME, MicroplanForm, MicroplanProblem, microplanDesign, microplanFormBody, microplanGroups, scopedPlaces, toMicroplanRow } from "./mobile-microplan";
import { keyFor, placesIn } from "./mobile-microplan-places.server";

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

  it("keeps as many CDDs as were added with Add CDD, and none that were taken off", () => {
    const five = Object.fromEntries(Array.from({ length: 5 }, (_, at) => [`cdd${at + 1}_name`, `CDD ${at + 1}`]));
    expect(toMicroplanRow({ ...base, ...five, cdd_count: 5 }).cdd_details).toHaveLength(5);
    // The fourth and fifth were removed on the phone: their answers stay there and are not part of the entry.
    expect(toMicroplanRow({ ...base, ...five, cdd_count: 3 }).cdd_names).toBe("CDD 1, CDD 2, CDD 3");
    expect(toMicroplanRow({ ...base, ...five, cdd_count: 0 }).cdd_details).toEqual([]);
    expect(() => toMicroplanRow({ ...base, cdd_count: MICROPLAN_CDD_MAX + 1 })).toThrow(MicroplanProblem);
    expect(() => toMicroplanRow({ ...base, cdd_count: 2, cdd2_phone: "0803" })).toThrow(/enter the CDD's name/);
  });

  it("asks for the same sections as the web form, in its order, then a card per CDD", () => {
    expect(microplanGroups().map((group) => group.id)).toEqual(["campaign", "admin", "flhf", "community", "settlement", "terrain", "population", "disability", "trachoma", "cdd", "cdd_1", "cdd_2", "cdd_3", "notes"]);
  });
});

describe("the form as the phone draws it", () => {
  const groups = microplanGroups();
  const ids = new Set(groups.flatMap((group) => group.questions.map((question) => question.id)));
  const question = (id: string) => groups.flatMap((group) => group.questions).find((item) => item.id === id);

  it("is named Geospatial Microplanning form and is a valid form", () => {
    expect(MICROPLAN_FORM_NAME).toBe("Geospatial Microplanning form");
    const body = microplanFormBody();
    expect(() => MicroplanForm.parse({ ...body, projectId: "b12b60c7-2081-4f0d-9055-f74dcf120798", projectName: "P", updatedAt: "2027-01-06T00:00:00.000Z", places: {} })).not.toThrow();
    expect(body.banks.length).toBeGreaterThan(100);
  });

  it("gives each of the eleven sections its number, picture and step, as the web form", () => {
    const design = MobileFormDesign.parse(microplanDesign());
    expect(design.steps.map((step) => step.label)).toEqual(["Campaign", "Administrative", "Frontline", "Community", "Settlement", "Terrain", "Estimated", "Disability", "Trachoma", "CDD", "Additional"]);
    const numbered = groups.filter((group) => group.design?.badge);
    expect(numbered.map((group) => group.design?.badge)).toEqual(Array.from({ length: 11 }, (_, at) => String(at + 1)));
    expect(numbered.every((group) => group.design?.image === `microplan-${group.id}`)).toBe(true);
    // Every section is on a step, so none gets a stray screen of its own.
    expect(new Set(design.steps.flatMap((step) => step.groups))).toEqual(new Set(groups.map((group) => group.id)));
  });

  it("starts a new entry on this year and NTD, as the web form", () => {
    expect(question("year_of_microplanning")?.initial).toBe("{year}");
    expect(question("campaign_type")?.initial).toBe("ntd");
  });

  it("works totals and distances out from questions the form really asks", () => {
    for (const item of groups.flatMap((group) => group.questions)) {
      for (const id of [...(item.derive?.sums ?? []).flat(), ...(item.derive?.points ?? []), ...(item.clears ?? []), ...(item.fills ? [item.fills] : [])]) expect(ids.has(id), `${item.id} → ${id}`).toBe(true);
    }
    expect(question("estimated_total_population")?.derive?.sums?.[0]).toContain("trachoma_6m_6y");
    expect(question("community_distance_to_flhf_km")?.derive?.points).toEqual(["community_gps", "flhf_gps"]);
  });

  it("repeats the CDD card with its number in every name and rule", () => {
    const repeat = microplanDesign().repeats?.[0];
    const template = MobileGroup.parse(repeat?.template);
    expect(repeat?.count).toBe("cdd_count");
    expect(repeat?.min).toBe(0);
    const third = JSON.parse(JSON.stringify(template).split("{n}").join("3"));
    expect(third).toEqual(MobileGroup.parse(groups.find((group) => group.id === "cdd_3")));
    expect(template.questions.every((item) => item.id.includes("{n}"))).toBe(true);
  });
});

describe("the facilities and settlements offered for a ward", () => {
  const shard = { Dala: { Gwammaja: [["Gwammaja PHC", 12.01, 8.5], ["Gwammaja PHC", 12.01, 8.5], ["Bakin Ruwa HP", null, null]] as [string, number | null, number | null][], "Kofar Ruwa": [["Kofar Ruwa Clinic", 12.02, 8.51]] as [string, number | null, number | null][] } };

  it("lists the ward's own, once each, with where they are when known", () => {
    expect(placesIn(shard, "Dala", "Gwammaja")).toEqual([
      { name: "Bakin Ruwa HP", lat: null, lng: null },
      { name: "Gwammaja PHC", lat: 12.01, lng: 8.5 },
    ]);
  });

  it("finds a ward or LGA written another way, and offers the whole LGA for a ward the list does not know", () => {
    expect(keyFor(shard, "dala lga")).toBe("Dala");
    expect(placesIn(shard, "DALA", "gwammaja ward")).toHaveLength(2);
    expect(placesIn(shard, "Dala", "Somewhere Else")).toHaveLength(3);
    expect(placesIn(shard, "Bichi", "Badume")).toEqual([]);
    // The FCT list files the municipal council under its long name.
    expect(keyFor({ Kuje: {}, "Abuja Municipal Area Council (AMAC)": {} }, "Abuja Municipal")).toBe("Abuja Municipal Area Council (AMAC)");
  });
});
