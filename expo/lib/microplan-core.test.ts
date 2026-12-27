import { describe, expect, test } from "bun:test";

import { isMicroplanId, microplanBlankId, microplanProblem, placeOptions, withPlaces } from "./microplan-core";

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
