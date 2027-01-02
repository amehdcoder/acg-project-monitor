import { describe, expect, test } from "bun:test";

import { absorb, chatRows, dayLabel, initials, listTime, shouldRing, unreadLabel, withPending, type ChatMsg } from "./chat-core";

const at = (y: number, m: number, d: number, h = 9, min = 0) => new Date(y, m - 1, d, h, min).toISOString();
const msg = (id: string, when: string, senderId = "a", mine = false): ChatMsg => ({ id, senderId, senderName: senderId === "a" ? "Ada Obi" : "Me", mine, text: id, label: null, imageUrl: null, reply: null, edited: false, at: when });

describe("messages kept on the phone", () => {
  test("a fresh page replaces what it covers and keeps older pages", () => {
    const store = [msg("1", at(2027, 1, 1)), msg("2", at(2027, 1, 2)), msg("3", at(2027, 1, 3))];
    const page = [msg("2", at(2027, 1, 2)), msg("4", at(2027, 1, 4))];
    expect(absorb(store, page).map((each) => each.id)).toEqual(["1", "2", "4"]);
  });
  test("a sent message is shown once when the server has it", () => {
    const store = [msg("1", at(2027, 1, 1))];
    const pending = [{ ...msg("1", at(2027, 1, 1)), state: "sending" as const }, { ...msg("9", at(2027, 1, 1, 10)), state: "sending" as const }];
    expect(withPending(store, pending).map((each) => [each.id, each.state])).toEqual([["1", undefined], ["9", "sending"]]);
  });
});

describe("conversation rows", () => {
  const now = new Date(2027, 0, 2, 12);
  test("day headings, names on the first of a run, newest first", () => {
    const rows = chatRows([msg("1", at(2027, 1, 1)), msg("2", at(2027, 1, 1, 9, 5)), msg("3", at(2027, 1, 2), "me", true)], now);
    expect(rows.map((row) => (row.kind === "day" ? row.label : `${row.id}:${row.showName}:${row.tail}`))).toEqual(["3:false:true", "Today", "2:false:true", "1:true:false", "Yesterday"]);
  });
  test("labels", () => {
    expect(dayLabel(at(2026, 12, 25), now)).toBe("25 Dec 2026");
    expect(listTime(at(2027, 1, 2, 8, 7), now)).toBe("08:07");
    expect(listTime(at(2027, 1, 1), now)).toBe("Yesterday");
    expect(listTime(at(2026, 12, 30), now)).toBe("Wednesday");
    expect(initials("ada lovelace obi")).toBe("AO");
    expect(unreadLabel(120)).toBe("99+");
  });
});

describe("ringing", () => {
  const now = new Date(2027, 0, 2, 12).getTime();
  const call = { id: "c", mine: false, startedAt: new Date(now - 5_000).toISOString() };
  test("rings for someone else's new call only", () => {
    expect(shouldRing(call, { now, handled: new Set(), inCall: false })).toBe(true);
    expect(shouldRing({ ...call, mine: true }, { now, handled: new Set(), inCall: false })).toBe(false);
    expect(shouldRing(call, { now, handled: new Set(["c"]), inCall: false })).toBe(false);
    expect(shouldRing(call, { now, handled: new Set(), inCall: true })).toBe(false);
    expect(shouldRing({ ...call, startedAt: new Date(now - 46_000).toISOString() }, { now, handled: new Set(), inCall: false })).toBe(false);
  });
});
