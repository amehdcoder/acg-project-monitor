import { describe, expect, it } from "vitest";

import { decodeJpeg, MAX_PHOTO_BYTES, photoBelongsTo, photoPath } from "./mobile-photos";

const project = "11111111-1111-4111-8111-111111111111";
const record = "22222222-2222-4222-8222-222222222222";
const photo = "33333333-3333-4333-8333-333333333333";
const jpeg = (size: number) => btoa(String.fromCharCode(0xff, 0xd8, 0xff, 0xe0) + "x".repeat(size - 4));

describe("pictures sent from the phone", () => {
  it("are stored under the project and the record they belong to", () => {
    expect(photoPath(project, record.toUpperCase(), photo)).toBe(`${project}/${record}/${photo}.jpg`);
  });

  it("are accepted on a record only when stored for that record", () => {
    const path = photoPath(project, record, photo);
    expect(photoBelongsTo(path, project, record)).toBe(true);
    expect(photoBelongsTo(path, project, photo)).toBe(false);
    expect(photoBelongsTo(path, record, record)).toBe(false);
    expect(photoBelongsTo(`${project}/${record}/../${photo}.jpg`, project, record)).toBe(false);
    expect(photoBelongsTo(`https://example.com/${photo}.jpg`, project, record)).toBe(false);
  });

  it("must be JPEG images", () => {
    expect("bytes" in decodeJpeg(jpeg(100))).toBe(true);
    expect(decodeJpeg(btoa("GIF89a not a jpeg"))).toEqual({ problem: "The picture must be a JPEG image" });
    expect(decodeJpeg("%%%")).toEqual({ problem: "The picture could not be read" });
  });

  it("are refused above the size limit", () => {
    expect("bytes" in decodeJpeg(jpeg(MAX_PHOTO_BYTES))).toBe(true);
    expect(decodeJpeg(jpeg(MAX_PHOTO_BYTES + 1))).toEqual({ problem: "The picture is too large" });
  });
});
