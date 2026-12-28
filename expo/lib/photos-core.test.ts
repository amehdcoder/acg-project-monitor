import { describe, expect, it } from "bun:test";

import { imageOf, isLocalPhoto, photosToAttach, shrinkTo } from "./photos-core";

describe("pictures on the phone", () => {
  it("names one patient photograph on a registration", () => {
    expect(photosToAttach("beneficiary", ["p/a/1.jpg", "p/a/2.jpg"])).toEqual({ kind: "beneficiary", paths: ["p/a/1.jpg"] });
  });

  it("names a potential case's pictures in order", () => {
    expect(photosToAttach("casesearch", ["p/c/1.jpg", "p/c/2.jpg"])).toEqual({ kind: "casesearch", paths: ["p/c/1.jpg", "p/c/2.jpg"] });
  });

  it("names nothing when no picture was stored, or on other kinds of entry", () => {
    expect(photosToAttach("beneficiary", [])).toBeNull();
    expect(photosToAttach("service", ["p/a/1.jpg"])).toBeNull();
  });

  it("shrinks only pictures larger than the limit, by their longer side", () => {
    expect(shrinkTo(4000, 3000, 1280)).toEqual({ width: 1280 });
    expect(shrinkTo(3000, 4000, 1280)).toEqual({ height: 1280 });
    expect(shrinkTo(1280, 960, 1280)).toBeNull();
    expect(shrinkTo(0, 0, 1280)).toBeNull();
  });

  it("recognises a kept picture and reads a browser picture's image", () => {
    expect(isLocalPhoto({ id: "x" })).toBe(true);
    expect(isLocalPhoto({ id: "" })).toBe(false);
    expect(isLocalPhoto("x")).toBe(false);
    expect(imageOf("data:image/jpeg;base64,AAAA")).toBe("AAAA");
    expect(imageOf(undefined)).toBeNull();
  });
});
