import { expect, test } from "bun:test";

import { downloadState, withBlank, type BlankForm } from "./blank-core";

const blank = (id: string, updatedAt: string, name = id): BlankForm => ({ id, name, projectId: "p", projectName: "Accelerate", questionCount: 3, updatedAt, downloadedAt: "2026-02-01T00:00:00Z" });

test("a form not on the phone is new, a changed one is updated, an unchanged one is current", () => {
  const blanks = [blank("a", "2026-01-01T00:00:00Z")];
  expect(downloadState({ id: "b", updatedAt: "2026-01-01T00:00:00Z" }, blanks)).toBe("new");
  expect(downloadState({ id: "a", updatedAt: "2026-01-05T00:00:00Z" }, blanks)).toBe("updated");
  expect(downloadState({ id: "a", updatedAt: "2026-01-01T00:00:00+00:00" }, blanks)).toBe("current");
});

test("downloading a form again replaces the copy on the phone", () => {
  const blanks = withBlank([blank("a", "2026-01-01T00:00:00Z", "Visit")], blank("a", "2026-01-05T00:00:00Z", "Visit"));
  expect(blanks).toHaveLength(1);
  expect(blanks[0]?.updatedAt).toBe("2026-01-05T00:00:00Z");
});
