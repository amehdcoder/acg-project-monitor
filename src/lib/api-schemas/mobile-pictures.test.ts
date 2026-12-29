import { describe, expect, it } from "vitest";

import { pictureIds, pictureRef, withImages } from "./mobile-pictures";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

describe("pictures a phone sends ahead of an entry", () => {
  const answers = { name: "Amina", front: pictureRef(A), back: pictureRef(B.toUpperCase()), note: "picture:not-an-id" };

  it("finds the pictures the answers name, and nothing that only looks like one", () => {
    expect(pictureIds(answers)).toEqual([A, B]);
  });

  it("puts each image in place, the way the web keeps a form's picture", () => {
    expect(withImages(answers, new Map([[A, "AAAA"], [B, "BBBB"]]))).toEqual({ name: "Amina", front: "data:image/jpeg;base64,AAAA", back: "data:image/jpeg;base64,BBBB", note: "picture:not-an-id" });
  });

  it("refuses the entry when a picture was not received", () => {
    expect(withImages(answers, new Map([[A, "AAAA"]]))).toBeNull();
  });
});
