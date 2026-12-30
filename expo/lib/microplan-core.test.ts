import { describe, expect, test } from "bun:test";

import { bankOptions, cddSlots, isMicroplanId, microplanBlankId, microplanName, microplanProblem, placeOptions, withPlaces } from "./microplan-core";

const places = { Kogi: { Bassa: ["Akuba"] }, Plateau: { Bassa: ["Jengre", "Kakkek"] } };

describe("the place choices of the microplanning form", () => {
  test("an LGA name shared by two States offers each State its own wards", () => {
    const options = placeOptions(places);
    expect(options.lga.filter((lga) => lga.parentValue === "Plateau").map((lga) => lga.value)).toEqual(["Plateau|Bassa"]);
    expect(options.ward.filter((ward) => ward.parentValue === "Plateau|Bassa").map((ward) => ward.label)).toEqual(["Jengre", "Kakkek"]);
    expect(options.ward.filter((ward) => ward.parentValue === "Kogi|Bassa").map((ward) => ward.label)).toEqual(["Akuba"]);
  });

  test("only State, LGA and Ward get the downloaded places", () => {
    const groups = [{ id: "admin", questions: [{ id: "state", options: [] }, { id: "lga", options: [] }, { id: "ward", options: [] }, { id: "flhf_name", options: [] }] }];
    const filled = withPlaces(groups, places)[0]?.questions ?? [];
    expect(filled.map((question) => question.options.length)).toEqual([2, 2, 3, 0]);
  });

  test("the form is kept once per project", () => {
    expect(isMicroplanId(microplanBlankId("b12b60c7-2081-4f0d-9055-f74dcf120798"))).toBe(true);
    expect(isMicroplanId("b12b60c7-2081-4f0d-9055-f74dcf120798")).toBe(false);
  });
});

describe("checks before a microplanning entry is finalized", () => {
  test("account numbers need exactly 10 digits", () => {
    expect(microplanProblem({ flhf_account_number: "12345" })).toContain("10 digits");
    expect(microplanProblem({ cdd1_name: "Aisha", cdd1_account_number: "0000000000" })).toContain("only zeros");
    expect(microplanProblem({ flhf_account_number: "0123456789", cdd1_name: "Aisha", cdd1_account_number: "0123456789" })).toBeNull();
  });

  test("a CDD with details needs a name", () => {
    expect(microplanProblem({ cdd1_phone: "08030000001" })).toContain("enter the CDD's name");
    expect(microplanProblem({})).toBeNull();
  });

  test("a second CDD that was typed and then switched off is not checked", () => {
    expect(microplanProblem({ cdd_more: "no", cdd2_account_number: "12" })).toBeNull();
    expect(microplanProblem({ cdd_more: "yes", cdd2_name: "Bello", cdd2_account_number: "12" })).toContain("CDD 2");
  });
});

describe("checks before a community recorded by its settlements is finalized", () => {
  const two = { has_settlements: "yes", settlement_count: "2", s1_settlement_name: "Gidan Gabas", s2_settlement_name: "Gidan Yamma" };

  test("every settlement needs a name of its own", () => {
    expect(microplanProblem(two)).toBeNull();
    expect(microplanProblem({ ...two, s2_settlement_name: "" })).toBe("Settlement 2: enter the settlement's name.");
    expect(microplanProblem({ ...two, s2_settlement_name: "gidan gabas" })).toContain("same name as settlement 1");
  });

  test("a settlement's CDDs get the same checks as a community's, and the community's own are left alone", () => {
    expect(microplanProblem({ ...two, s2_has_cdd: "yes", s2_cdd_count: "1", s2_cdd1_name: "Aisha", s2_cdd1_account_number: "123" })).toContain("Settlement 2 (Gidan Yamma), CDD 1 account number");
    expect(microplanProblem({ ...two, s2_has_cdd: "no", s2_cdd_count: "1", s2_cdd1_account_number: "123" })).toBeNull();
    expect(microplanProblem({ ...two, cdd_count: "1", cdd1_account_number: "123" })).toBeNull();
  });
});

describe("the form drawn as its web version", () => {
  test("CDDs added with Add CDD are each checked, and one taken off is not", () => {
    expect(microplanProblem({ cdd_count: 4, cdd4_phone: "0803" })).toContain("CDD 4");
    expect(microplanProblem({ cdd_count: 3, cdd4_phone: "0803" })).toBeNull();
    expect(microplanProblem({ cdd_count: 0, cdd1_account_number: "12" })).toBeNull();
    expect(cddSlots({ cdd_count: "2" })).toEqual([1, 2]);
  });

  test("every bank question offers the bank list, and nothing else changes", () => {
    const groups = [{ id: "flhf", questions: [{ id: "flhf_bank", options: [], suggest: "banks" }, { id: "flhf_name", options: [], suggest: "flhf" }] }];
    const filled = withPlaces(groups, {}, bankOptions(["Access Bank", "Zenith Bank"]))[0]?.questions ?? [];
    expect(filled.map((question) => question.options.map((option) => option.value))).toEqual([["Access Bank", "Zenith Bank"], []]);
  });

  test("a copy kept under the earlier name is listed under the new one", () => {
    expect(microplanName("Geo Microplanning — New Entry")).toBe("Geospatial Microplanning form");
    expect(microplanName("Something else")).toBe("Something else");
  });
});
