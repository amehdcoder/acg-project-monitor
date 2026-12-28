import { describe, expect, it } from "bun:test";

import { inProject, knownProjects, pickProject, projectInitials } from "./project-core";

const a = { id: "a", name: "Accelerate", recordsEnabled: true, recordsTitle: null };
const b = { id: "b", name: "Bright Eyes", recordsEnabled: false, recordsTitle: null };

describe("the open project", () => {
  it("is the one last chosen, while the person still belongs to it", () => {
    expect(pickProject([a, b], "b")).toBe(b);
    expect(pickProject([a], "b")).toBe(a);
    expect(pickProject([b, a], null)).toBe(a);
    expect(pickProject([], "a")).toBeNull();
  });

  it("shows only its own forms and entries", () => {
    expect(inProject({ projectId: "a" }, a)).toBe(true);
    expect(inProject({ projectId: "b" }, a)).toBe(false);
  });

  it("matches an older form entry by its project's name, and never hides other older entries", () => {
    expect(inProject({ kind: "form", detail: "Accelerate" }, a)).toBe(true);
    expect(inProject({ kind: "form", detail: "Bright Eyes" }, a)).toBe(false);
    expect(inProject({ kind: "service", detail: "Counselling" }, a)).toBe(true);
    expect(inProject({ projectId: "b" }, null)).toBe(true);
  });

  it("is badged with its initials", () => {
    expect(projectInitials("Bright Eyes")).toBe("BE");
    expect(projectInitials("accelerate")).toBe("A");
    expect(projectInitials("(SARMAAN) II")).toBe("SI");
    expect(projectInitials("  ")).toBe("?");
  });

  it("includes projects whose forms are on the phone even when the member list is not", () => {
    expect(knownProjects([b], [{ projectId: "a", projectName: "Accelerate" }, { projectId: "b", projectName: "Bright Eyes" }]).map((project) => project.id)).toEqual(["a", "b"]);
  });
});
