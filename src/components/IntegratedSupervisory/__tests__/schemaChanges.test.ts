import { describe, it, expect } from "vitest";
import { diffKoboSchema, reconcileSchema, indexQuestions } from "../schemaChanges";

const v1 = [
  { type: "begin_group", name: "loc" },
  { type: "text", name: "state", label: ["State"] },
  { type: "end_group" },
  { type: "select_one yn", name: "visited", label: ["Visited?"] },
  { type: "integer", name: "hh", label: ["Households"] },
  { type: "note", name: "intro", label: ["Hi"] },
];
const c1 = [{ list_name: "yn", name: "yes", label: ["Yes"] }, { list_name: "yn", name: "no", label: ["No"] }];

describe("Kobo schema change detection", () => {
  it("indexes answerable questions by group path, ignoring notes and groups", () => {
    expect([...indexQuestions(v1).keys()]).toEqual(["loc/state", "visited", "hh"]);
  });

  it("reports added, removed, relabelled, retyped and choice changes", () => {
    const v2 = [
      { type: "begin_group", name: "loc" },
      { type: "text", name: "state", label: ["State of residence"] },
      { type: "end_group" },
      { type: "select_one yn", name: "visited", label: ["Visited?"] },
      { type: "decimal", name: "hh", label: ["Households"] },
      { type: "text", name: "remarks", label: ["Remarks"] },
    ];
    const c2 = [...c1, { list_name: "yn", name: "dk", label: ["Don't know"] }];
    const r = diffKoboSchema({ survey: [...v1, { type: "text", name: "old", label: "Old" }], choices: c1 }, { survey: v2, choices: c2 });
    expect(r.added.map((q) => q.path)).toEqual(["remarks"]);
    expect(r.removed.map((q) => q.path)).toEqual(["old"]);
    expect(r.relabelled[0]).toMatchObject({ path: "loc/state", previousLabel: "State", label: "State of residence" });
    expect(r.retyped[0]).toMatchObject({ path: "hh", previousType: "integer", type: "decimal" });
    expect(r.choicesChanged[0]).toMatchObject({ path: "visited", added: ["Don't know"] });
    expect(r.total).toBe(5);
  });

  it("does not report a first download as an update", () => {
    const r = reconcileSchema(null, { survey: v1, choices: c1, version: "vA" });
    expect(r.changed).toBe(false);
    expect(r.schemaVersion).toBe("vA");
  });

  it("reports nothing when the version id changes but questions are identical", () => {
    const r = reconcileSchema({ survey: v1, choices: c1, schemaVersion: "vA" }, { survey: v1, choices: c1, version: "vB" });
    expect(r.changed).toBe(false);
  });

  it("reports a change when a question is added", () => {
    const r = reconcileSchema(
      { survey: v1, choices: c1, schemaVersion: "vA" },
      { survey: [...v1, { type: "text", name: "x", label: "X" }], choices: c1, version: "vB" },
    );
    expect(r.changed).toBe(true);
    expect(r.schemaChange?.added).toHaveLength(1);
    expect(r.schemaChange?.fromVersion).toBe("vA");
  });
});
