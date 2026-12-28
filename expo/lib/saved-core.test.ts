import { describe, expect, test } from "bun:test";

import { CHECK_EVERY, fingerprint, isNew, mergeRows, nextCheck, RETRY_AFTER, sharedReads } from "./saved-core";

describe("only new data replaces what the phone holds", () => {
  test("the same answer again changes nothing", () => {
    const held = fingerprint({ records: [{ id: "a", name: "Amina" }] });
    expect(isNew(held, fingerprint({ records: [{ id: "a", name: "Amina" }] }))).toBe(false);
  });
  test("a new entry or a changed one does", () => {
    const held = fingerprint({ records: [{ id: "a", name: "Amina" }] });
    expect(isNew(held, fingerprint({ records: [{ id: "a", name: "Amina" }, { id: "b", name: "Bala" }] }))).toBe(true);
    expect(isNew(held, fingerprint({ records: [{ id: "a", name: "Amina Bello" }] }))).toBe(true);
  });
  test("with nothing held yet, the first answer is new", () => {
    expect(isNew(null, fingerprint([]))).toBe(true);
  });
});

describe("when to look again", () => {
  test("sooner after no answer than after one", () => {
    expect(nextCheck(true)).toBe(CHECK_EVERY);
    expect(nextCheck(false)).toBe(RETRY_AFTER);
    expect(RETRY_AFTER).toBeLessThan(CHECK_EVERY);
  });
});

describe("one read per list at a time", () => {
  test("two screens asking together share the read, a later one reads again", async () => {
    const read = sharedReads();
    let calls = 0;
    const load = async () => ++calls;
    const [first, second] = await Promise.all([read("setup:p", load), read("setup:p", load)]);
    expect([first, second, calls]).toEqual([1, 1, 1]);
    expect(await read("setup:p", load)).toBe(2);
  });
  test("a failed read is not kept for the next try", async () => {
    const read = sharedReads();
    await expect(read("k", async () => Promise.reject(new Error("no signal")))).rejects.toThrow();
    expect(await read("k", async () => "ok")).toBe("ok");
  });
});

describe("rows read again over rows on screen", () => {
  test("new first, changed replaced, pages already loaded kept", () => {
    const shown = [{ id: "a", n: 1 }, { id: "b", n: 1 }, { id: "z", n: 1 }];
    expect(mergeRows(shown, [{ id: "c", n: 1 }, { id: "a", n: 2 }, { id: "b", n: 1 }])).toEqual([{ id: "c", n: 1 }, { id: "a", n: 2 }, { id: "b", n: 1 }, { id: "z", n: 1 }]);
  });
});
