import { describe, expect, it } from "bun:test";

import { linkPlaces, placeChoices, placeLevel, type Places } from "./places-core";

const places: Places = {
  Kano: { Dala: ["Adakawa", "Bakin Ruwa"], Obi: ["Kano ward"] },
  Benue: { Obi: ["Adum East", "Ito"], Gboko: ["Gboko Central"] },
};
const q = (id: string, label: string, extra: Partial<{ type: string; options: { label: string; value: string; parentValue: string | null }[] }> = {}) => ({
  id,
  name: id,
  type: extra.type ?? "text",
  label,
  options: extra.options ?? [],
  cascadeParentId: null,
});
const names = (result: { options: { value: string }[] }) => result.options.map((option) => option.value);

describe("State, LGA and Ward questions", () => {
  it("are recognised by the names the web register uses, and by their labels", () => {
    expect(placeLevel(q("state", "State"))).toBe("state");
    expect(placeLevel(q("lga", "LGA"))).toBe("lga");
    expect(placeLevel(q("res_ward", "Ward"))).toBe("ward");
    expect(placeLevel(q("q7", "Local Government Area (LGA)"))).toBe("lga");
    expect(placeLevel(q("q8", "Select the State"))).toBe("state");
  });

  it("leave other questions, and questions with their own choices, alone", () => {
    expect(placeLevel(q("ward_head_name", "Name of the ward head"))).toBeNull();
    expect(placeLevel(q("state_of_health", "State of health"))).toBeNull();
    expect(placeLevel(q("state", "State", { type: "select_one", options: [{ label: "Kano", value: "kano", parentValue: null }] }))).toBeNull();
    expect(placeLevel(q("state", "State", { type: "number" }))).toBeNull();
  });

  it("link an LGA to the State before it and a Ward to the LGA before it", () => {
    const [group] = linkPlaces([{ questions: [q("state", "State"), q("lga", "LGA"), q("ward", "Ward"), q("village", "Village")] }], places);
    expect(group?.questions.map((item) => [item.type, item.cascadeParentId])).toEqual([
      ["select_one", null],
      ["select_one", "state"],
      ["select_one", "lga"],
      ["text", null],
    ]);
  });

  it("stay as they are when the registry is not on the phone, or a Ward has no LGA to follow", () => {
    const groups = [{ questions: [q("ward", "Ward")] }];
    expect(linkPlaces(groups, null)).toBe(groups);
    expect(linkPlaces(groups, places)).toBe(groups);
  });

  it("offer every State, then only the chosen State's LGAs, then only the chosen LGA's wards", () => {
    expect(names(placeChoices(places, "state", "", ""))).toEqual(["Benue", "Kano"]);
    expect(names(placeChoices(places, "lga", "Kano", ""))).toEqual(["Dala", "Obi"]);
    expect(names(placeChoices(places, "ward", "Benue", "Obi"))).toEqual(["Adum East", "Ito"]);
    expect(names(placeChoices(places, "ward", "Kano", "Obi"))).toEqual(["Kano ward"]);
  });

  it("wait for the question above, and fall back to typing when its answer is not in the registry", () => {
    expect(placeChoices(places, "lga", "", "")).toEqual({ options: [], waiting: true });
    expect(placeChoices(places, "ward", "Kano", "")).toEqual({ options: [], waiting: true });
    expect(placeChoices(places, "lga", "Atlantis", "")).toEqual({ options: [], waiting: false });
    expect(placeChoices(places, "ward", "Kano", "Nowhere")).toEqual({ options: [], waiting: false });
  });

  it("offer every LGA when the form asks for no State", () => {
    expect(names(placeChoices(places, "lga", "", "", false))).toEqual(["Dala", "Gboko", "Obi"]);
  });
});
