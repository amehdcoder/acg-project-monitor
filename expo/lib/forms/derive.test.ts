import { describe, expect, test } from "bun:test";

import { applyClears, applyDerived, derivedValue, haversineKm, initialAnswers, isDerived } from "./derive";
import { referenceMap, type FormGroup, type FormQuestion } from "./logic";

const q = (id: string, extra: Partial<FormQuestion> = {}): FormQuestion => ({ id, name: id, type: "number", label: id, hint: null, required: false, relevant: null, options: [], cascadeParentId: null, min: null, max: null, step: null, unit: null, wholeNumber: false, calculation: null, defaultToday: false, ...extra });
const on = "${tra} = 'yes'";
const groups: FormGroup[] = [
  {
    id: "g",
    label: "g",
    relevant: null,
    questions: [
      q("year", { initial: "{year}" }),
      q("kind", { type: "select_one", initial: "ntd" }),
      q("ward", { type: "text", clears: ["flhf", "gps_b"] }),
      q("flhf", { type: "text" }),
      q("total", { derive: { kind: "sum", sums: [["t1", "t2"], ["a", "b"]], note: "Sum of age groups" } }),
      q("a"),
      q("b"),
      q("tra", { type: "select_one" }),
      q("t1", { relevant: on }),
      q("t2", { relevant: on }),
      q("ttotal", { relevant: on, derive: { kind: "sum", sums: [["t1", "t2"]], locked: true } }),
      q("gps_a", { type: "geopoint" }),
      q("gps_b", { type: "geopoint" }),
      q("km", { derive: { kind: "distance", points: ["gps_a", "gps_b"] } }),
    ],
  },
];
const map = referenceMap(groups, "id");
const at = (id: string) => groups[0]!.questions.find((item) => item.id === id)!;
const derive = (answers: Record<string, unknown>) => applyDerived(groups, answers, map, "id");

describe("values the form works out itself", () => {
  test("the total is the sum of the age groups, and stays typed while there are none", () => {
    expect(derive({ a: "800", b: "1200" })["total"]).toBe("2000");
    expect(derivedValue(at("total"), groups, { total: "420" }, map, "id")).toBeNull();
    expect(derive({ total: "420" })["total"]).toBe("420");
    expect(isDerived(at("total"), null)).toBe(false);
    expect(isDerived(at("total"), 2000)).toBe(true);
  });

  test("trachoma age groups decide the total only while they are switched on", () => {
    expect(derive({ a: "800", b: "1200", tra: "yes", t1: "150", t2: "900" })["total"]).toBe("1050");
    // Switched off, their figures stay on the phone but no longer count.
    expect(derive({ a: "800", b: "1200", tra: "no", t1: "150", t2: "900" })["total"]).toBe("2000");
  });

  test("a total that is never typed empties once there is nothing to add up", () => {
    expect(derive({ tra: "yes", t1: "5" })["ttotal"]).toBe("5");
    expect(derive({ tra: "yes", ttotal: "5" })["ttotal"]).toBeUndefined();
    expect(isDerived(at("ttotal"), null)).toBe(true);
  });

  test("a figure cleared after being worked out leaves the last total, as on the web", () => {
    expect(derive({ total: "2000" })["total"]).toBe("2000");
  });

  test("the distance comes from the two GPS points once both are captured", () => {
    const kano = { lat: 12, lng: 8.5, accuracy: 5 };
    expect(derive({ gps_a: kano })["km"]).toBeUndefined();
    expect(derive({ gps_a: kano, gps_b: { lat: 12.1, lng: 8.5, accuracy: null } })["km"]).toBe("11.1");
    expect(haversineKm({ lat: 12, lng: 8.5 }, { lat: 12, lng: 8.5 })).toBe(0);
  });

  test("nothing changed gives the same answers back", () => {
    const answers = { a: "1", b: "2", total: "3" };
    expect(derive(answers)).toBe(answers);
  });
});

describe("what a new entry starts with and what a change empties", () => {
  test("this year and the default campaign, never over an answer already given", () => {
    expect(initialAnswers(groups, {}, "id", new Date(2026, 11, 30))).toEqual({ year: "2026", kind: "ntd" });
    expect(initialAnswers(groups, { year: "2025" }, "id", new Date(2026, 11, 30))).toEqual({ kind: "ntd" });
  });

  test("a new ward empties what was picked for the old one", () => {
    const next: Record<string, unknown> = { ward: "B", flhf: "Old PHC", gps_b: { lat: 1, lng: 1 }, a: "5" };
    applyClears(at("ward"), groups, next, "id");
    expect(next).toEqual({ ward: "B", a: "5" });
  });
});
