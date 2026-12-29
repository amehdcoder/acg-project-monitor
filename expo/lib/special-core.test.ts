import { describe, expect, it } from "bun:test";

import { isSpecialId, localPhotosIn, signatureImage, withStoredPhotos } from "./special-core";

describe("special forms on the phone", () => {
  it("knows a special form by its id", () => {
    expect(isSpecialId("special-bmz-0b0e7a52-5a4f-4a55-9d8e-1c2d3e4f5a6b")).toBe(true);
    expect(isSpecialId("microplan-0b0e7a52-5a4f-4a55-9d8e-1c2d3e4f5a6b")).toBe(false);
    expect(isSpecialId("0b0e7a52-5a4f-4a55-9d8e-1c2d3e4f5a6b")).toBe(false);
  });

  it("finds the pictures among the answers and leaves a position alone", () => {
    const answers = { gps: { lat: 12, lng: 8 }, evidence_signboard: { id: "p1" }, remarks: "ok" };
    expect(localPhotosIn(answers)).toEqual([{ key: "evidence_signboard", photo: { id: "p1" } }]);
  });

  it("sends each picture as where the server keeps it, and never a picture that was not stored", () => {
    const answers = { a: { id: "p1" }, b: { id: "p2" }, c: "text" };
    expect(withStoredPhotos(answers, { a: "u/e/p1.jpg" })).toEqual({ a: "u/e/p1.jpg", c: "text" });
  });

  it("makes a signature only from a real stroke", () => {
    expect(signatureImage([], 300, 180)).toBeNull();
    expect(signatureImage(["M10 10"], 300, 180)).toBeNull();
    const image = signatureImage(["M10 10 L20 20"], 300, 180);
    expect(image).toMatch(/^data:image\/svg\+xml;utf8,/);
    expect(decodeURIComponent(image ?? "")).toContain('<path d="M10 10 L20 20"/>');
  });
});
