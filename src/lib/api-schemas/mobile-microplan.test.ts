import { describe, expect, it } from "vitest";

import { MobileFormDesign, MobileGroup } from "./mobile";
import { MICROPLAN_CDD_MAX, MICROPLAN_FORM_NAME, MicroplanForm, MicroplanProblem, microplanDesign, microplanFormBody, microplanGroups, microplanMarks, microplanRowIds, scopedPlaces, toMicroplanRow, toMicroplanRows } from "./mobile-microplan";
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

  it("keeps only the age groups of the kind of MDA chosen", () => {
    const ages = { estimated_children_0_4: 800, estimated_children_5_14: 1200, estimated_adults_15_plus: 3000, number_of_households: 40 };
    const trachoma = { trachoma_0_5_months: 150, trachoma_6m_6y: 900, trachoma_7_14y: 1100, trachoma_15_plus: 2800, trachoma_1_9_male: 70, trachoma_households: 55 };
    const asTrachoma = toMicroplanRow({ ...base, ...ages, ...trachoma, mda_type: "trachoma" });
    expect([asTrachoma.estimated_total_population, asTrachoma.trachoma_6m_6y, asTrachoma.trachoma_1_9_male, asTrachoma.number_of_households]).toEqual([4950, 900, 70, 55]);
    expect([asTrachoma.estimated_children_0_4, asTrachoma.estimated_children_5_14, asTrachoma.estimated_adults_15_plus]).toEqual([null, null, null]);
    const asStandard = toMicroplanRow({ ...base, ...ages, ...trachoma, mda_type: "standard", trachoma_enabled: "yes" });
    expect([asStandard.estimated_total_population, asStandard.estimated_children_0_4, asStandard.number_of_households]).toEqual([5000, 800, 40]);
    expect([asStandard.trachoma_0_5_months, asStandard.trachoma_15_plus, asStandard.trachoma_1_9_male]).toEqual([null, null, null]);
    expect([asTrachoma.mda_type, asStandard.mda_type, toMicroplanRow(base).mda_type]).toEqual(["trachoma", "standard", null]);
  });

  it("applies the kind of MDA to every settlement of the community", () => {
    const place = { ...base, community_gps: { lat: 12.0, lng: 8.5, accuracy: null }, flhf_gps: { lat: 12.0, lng: 8.5, accuracy: null }, has_settlements: "yes", settlement_count: 1, s1_settlement_name: "Gidan Gabas", s1_settlement_gps: { lat: 12.01, lng: 8.5, accuracy: 4 }, s1_estimated_children_0_4: 10, s1_trachoma_6m_6y: 25, s1_trachoma_15_plus: 40, s1_number_of_households: 9 };
    const trachoma = toMicroplanRows({ ...place, mda_type: "trachoma" })[1];
    expect([trachoma?.estimated_total_population, trachoma?.trachoma_6m_6y, trachoma?.estimated_children_0_4, trachoma?.number_of_households]).toEqual([65, 25, null, 9]);
    expect(toMicroplanRows({ ...place, mda_type: "trachoma" }).map((row) => row.mda_type)).toEqual(["trachoma", "trachoma"]);
    const standard = toMicroplanRows({ ...place, mda_type: "standard" })[1];
    expect([standard?.estimated_total_population, standard?.trachoma_6m_6y, standard?.estimated_children_0_4]).toEqual([10, null, 10]);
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
    expect(microplanGroups().map((group) => group.id)).toEqual(["campaign", "admin", "flhf", "community", "settlement", "su_1", "terrain", "population", "trachoma", "disability", "cdd", "cdd_1", "cdd_2", "cdd_3", "notes"]);
  });
});

describe("a community recorded by its settlements", () => {
  const two = {
    ...base,
    has_settlements: "yes",
    settlement_count: 2,
    community_leader_name: "Mal. Sani",
    community_gps: { lat: 12.0, lng: 8.5, accuracy: 5 },
    flhf_gps: { lat: 12.0, lng: 8.5, accuracy: null },
    // Left over from before the switch was turned on: never counted.
    estimated_total_population: 9999,
    cdd_count: 1,
    cdd1_name: "Community CDD",
    terrain_type: "hilly",
    s1_settlement_name: "Gidan Gabas",
    s1_settlement_gps: { lat: 12.01, lng: 8.5, accuracy: 4 },
    s1_terrain_type: "flat",
    s1_estimated_children_0_4: 10,
    s1_estimated_children_5_14: 20,
    s1_estimated_adults_15_plus: 30,
    s1_number_of_households: 12,
    s1_pwd_visual: 2,
    s1_pwd_hearing: 1,
    s1_has_cdd: "yes",
    s1_cdd_count: 2,
    s1_cdd1_name: "Aisha",
    s1_cdd2_name: "Bala",
    s1_cdd_from_community: "yes",
    s2_settlement_name: "Gidan Yamma",
    s2_settlement_gps: { lat: 12.02, lng: 8.5, accuracy: null },
    s2_estimated_total_population: 400,
    s2_accessibility: "hard_to_reach",
    s2_has_cdd: "no",
    s2_cdd_count: 3,
    s2_cdd1_name: "Not kept",
  };

  it("makes the community's own entry without figures, then one per settlement with only its own", () => {
    const rows = toMicroplanRows(two);
    expect(rows.map((row) => [row.community_name, row.community_leader_name, row.settlement_name])).toEqual([
      ["Unguwar Liman", "Mal. Sani", null],
      ["Unguwar Liman", "Mal. Sani", "Gidan Gabas"],
      ["Unguwar Liman", "Mal. Sani", "Gidan Yamma"],
    ]);
    expect(rows.map((row) => row.estimated_total_population)).toEqual([null, 60, 400]);
    expect(rows.map((row) => row.terrain_type)).toEqual([null, "flat", null]);
    expect(rows.map((row) => row.accessibility)).toEqual([null, null, "hard_to_reach"]);
    expect(rows.map((row) => row.pwd_total)).toEqual([null, 3, null]);
    expect(rows.map((row) => row.number_of_households)).toEqual([null, 12, null]);
    expect(rows.map((row) => row.cdd_details.map((cdd) => cdd.name))).toEqual([[], ["Aisha", "Bala"], []]);
    expect(rows.map((row) => row.cdd_from_community)).toEqual([null, true, null]);
    expect(rows[1]?.settlement_distance_to_flhf_km).toBeGreaterThan(1);
    expect(rows[1]?.community_distance_to_flhf_km).toBe(rows[1]?.settlement_distance_to_flhf_km);
    expect(rows.map((row) => row.community_latitude)).toEqual([12.0, 12.0, 12.0]);
  });

  it("marks the entries as the dashboard reads the Kobo form's: a community rolled up from its settlements", () => {
    expect(microplanMarks(["a"])).toEqual([null]);
    expect(microplanMarks(["a", "b", "c"])).toEqual([
      { kind: "community", community_key: "a", measure_scope: "settlement_rollup" },
      { kind: "settlement", community_key: "a", measure_scope: "settlement", settlement_index: 0 },
      { kind: "settlement", community_key: "a", measure_scope: "settlement", settlement_index: 1 },
    ]);
  });

  it("needs the community's GPS and each settlement's own", () => {
    expect(() => toMicroplanRows({ ...two, community_gps: null })).toThrow(/community's GPS/);
    expect(() => toMicroplanRows({ ...two, s2_settlement_gps: null })).toThrow(/Settlement 2 \(Gidan Yamma\): capture its GPS/);
  });

  it("records a community without settlements as one entry, as before", () => {
    const rows = toMicroplanRows({ ...two, has_settlements: "no" });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.estimated_total_population).toBe(9999);
    expect(rows[0]?.cdd_details.map((cdd) => cdd.name)).toEqual(["Community CDD"]);
    expect(toMicroplanRows(base)).toEqual([toMicroplanRow(base)]);
  });

  it("needs a count, and a name of its own for every settlement", () => {
    expect(() => toMicroplanRows({ ...two, settlement_count: "" })).toThrow(/how many settlements/);
    expect(() => toMicroplanRows({ ...two, settlement_count: 51 })).toThrow(MicroplanProblem);
    expect(() => toMicroplanRows({ ...two, s2_settlement_name: " " })).toThrow(/Settlement 2: enter the settlement's name/);
    expect(() => toMicroplanRows({ ...two, s2_settlement_name: "gidan gabas" })).toThrow(/same name as settlement 1/);
  });

  it("names the settlement whose figures or CDDs are wrong", () => {
    expect(() => toMicroplanRows({ ...two, s2_estimated_total_population: -4 })).toThrow(/Settlement 2 \(Gidan Yamma\)/);
    expect(() => toMicroplanRows({ ...two, s1_cdd1_account_number: "123" })).toThrow(/Settlement 1 \(Gidan Gabas\).*10 digits/);
    expect(() => toMicroplanRows({ ...two, s1_cdd_count: "" })).toThrow(/how many CDDs/);
  });

  it("gives every settlement an id that is the same each time the form is sent", async () => {
    const entry = "b12b60c7-2081-4f0d-9055-f74dcf120798";
    const ids = await microplanRowIds(entry, 3);
    expect(ids[0]).toBe(entry);
    expect(new Set(ids).size).toBe(3);
    expect(ids.every((id) => /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id) || id === entry)).toBe(true);
    expect(await microplanRowIds(entry.toUpperCase(), 3)).toEqual([entry.toUpperCase(), ids[1], ids[2]]);
  });

  it("asks the community's own figures only when it has no settlements", () => {
    const groups = microplanGroups();
    for (const id of ["settlement", "terrain", "population", "trachoma", "disability", "cdd", "cdd_1"]) expect(groups.find((group) => group.id === id)?.relevant).toContain("${has_settlements} != 'yes'");
    for (const id of ["campaign", "admin", "flhf", "community", "notes"]) expect(groups.find((group) => group.id === id)?.relevant).toBeNull();
    expect(groups.find((group) => group.id === "su_1")?.relevant).toBe("${has_settlements} = 'yes' and ${settlement_count} >= 1");
    const repeat = microplanDesign().repeats?.[1];
    expect(repeat?.count).toBe("settlement_count");
    const fourth = JSON.parse(JSON.stringify(MobileGroup.parse(repeat?.template)).split("{n}").join("4"));
    expect(fourth.id).toBe("su_4");
    expect(fourth.questions.find((item: { id: string }) => item.id === "s4_settlement_name")?.required).toBe(true);
    expect(fourth.questions.find((item: { id: string }) => item.id === "s4_cdd2_name")?.relevant).toBe("${s4_has_cdd} = 'yes' and ${s4_cdd_count} >= 2");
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
    expect(design.steps.map((step) => step.label)).toEqual(["Campaign", "Administrative", "Frontline", "Community", "Settlement", "Terrain", "Estimated", "Estimated", "Disability", "CDD", "Additional"]);
    const numbered = groups.filter((group) => group.design?.badge);
    expect(numbered.map((group) => group.design?.badge)).toEqual(["1", "2", "3", "4", "5", "6", "7", "7", "8", "9", "10"]);
    // The population is asked once: the standard section or the trachoma one takes step 7, never both.
    const shown = (id: string) => groups.find((group) => group.id === id)?.relevant ?? "";
    expect(shown("population")).toContain("${mda_type} != 'trachoma'");
    expect(shown("trachoma")).toContain("${mda_type} = 'trachoma'");
    const mda = groups.find((group) => group.id === "campaign")?.questions.find((question) => question.id === "mda_type");
    expect(mda?.required).toBe(true);
    expect(mda?.options?.map((option) => option.label)).toEqual(["Trachoma MDA", "Standard MDA"]);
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
      for (const id of [...(item.derive?.sums ?? []).flat(), ...(item.derive?.points ?? []), ...(item.clears ?? []), ...(item.fills ? [item.fills] : [])]) // A settlement beyond the first is asked from the repeated section, under the first one's names.
        expect(ids.has(id.replace(/^s\d+_/, "s1_")), `${item.id} → ${id}`).toBe(true);
    }
    expect(question("estimated_total_population")?.derive?.sums?.[0]).toContain("estimated_children_0_4");
    expect(question("trachoma_total")?.derive?.sums?.[0]).toContain("trachoma_6m_6y");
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
