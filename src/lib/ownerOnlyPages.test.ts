import { describe, it, expect } from "vitest";
import { OWNER_ONLY_PAGE_IDS, REMOVED_PAGE_IDS, ownerOnlyPageAllowed } from "./ownerOnlyPages";

describe("mandatory Owner and Co-owner pages", () => {
  it.each(OWNER_ONLY_PAGE_IDS)("restricts %s regardless of other role or page grants", page => {
    expect(ownerOnlyPageAllowed(page, false, false)).toBe(false);
    expect(ownerOnlyPageAllowed(page, true, true)).toBe(true);
    expect(ownerOnlyPageAllowed(page, false, true)).toBe(true);
  });
  it("leaves unrelated and MDA Lens pages unchanged", () => {
    for (const page of ["forms", "cases", "integrations", "users", "microplanning", "integrated-supervisory", "amehnities-ai"]) {
      expect(ownerOnlyPageAllowed(page, false, false)).toBe(true);
    }
  });
});
 describe("removed pages", () => {
  it.each(REMOVED_PAGE_IDS)("denies %s to every account", page => {
    for (const [owner, ownerLevel] of [[false, false], [true, true], [false, true]]) {
      expect(ownerOnlyPageAllowed(page, owner!, ownerLevel!)).toBe(false);
    }
  });
});
