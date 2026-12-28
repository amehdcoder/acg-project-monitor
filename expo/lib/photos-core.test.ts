import { describe, expect, it } from "bun:test";

import { imageOf, isLocalPhoto, shrinkTo, withPhotos } from "./photos-core";

describe("pictures on the phone", () => {
  it("names one patient photograph on a registration", () => {
    expect(withPhotos("beneficiary", { id: "a" }, ["p/a/1.jpg"])).toEqual({ id: "a", photoPath: "p/a/1.jpg" });
  });

  it("names a potential case's pictures in order", () => {
    expect(withPhotos("casesearch", { id: "c" }, ["p/c/1.jpg", "p/c/2.jpg"])).toEqual({ id: "c", photos: ["p/c/1.jpg", "p/c/2.jpg"] });
  });

  it("sends an entry unchanged when it has no stored picture", () => {
    const payload = { id: "a" };
    expect(withPhotos("beneficiary", payload, [])).toBe(payload);
    expect(withPhotos("service", payload, ["p/a/1.jpg"])).toBe(payload);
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
