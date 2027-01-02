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

import { clock, completeMention, mentionQuery, patch, percent, ticks, typingLine, withMentions } from "./chat-core";

const base = { id: "m1", senderId: "u1", senderName: "Amina Bello", mine: true, text: "Hello", label: null, imageUrl: null, reply: null, edited: false, at: "2027-01-02T08:00:00.000Z" };

test("a message shows read only when every other member has read it", () => {
  expect(ticks({ ...base, readBy: 2 }, 3)).toBe("sent");
  expect(ticks({ ...base, readBy: 3 }, 3)).toBe("read");
  expect(ticks({ ...base, readBy: 0 }, 0)).toBe("sent");
  expect(ticks({ ...base, readBy: 3, state: "sending" }, 3)).toBe("sending");
});

test("who is writing is said as the web app says it", () => {
  expect(typingLine([])).toBe("");
  expect(typingLine(["Amina"])).toBe("Amina is writing…");
  expect(typingLine(["Amina", "Musa"])).toBe("Amina and Musa are writing…");
  expect(typingLine(["Amina", "Musa", "Ngozi"])).toBe("Amina and 2 others are writing…");
});

test("a mention is offered after @ and stored in the form the web app links", () => {
  expect(mentionQuery("Thanks @Am")).toBe("Am");
  expect(mentionQuery("@")).toBe("");
  expect(mentionQuery("mail me at a@b.com now")).toBeNull();
  expect(completeMention("Thanks @Am", "Amina Bello")).toBe("Thanks @Amina Bello ");
  expect(withMentions("Thanks @Amina Bello and @Amina", [{ id: "1", name: "Amina" }, { id: "2", name: "Amina Bello" }])).toBe("Thanks @[Amina Bello](2) and @[Amina](1)");
});

test("recording time, poll shares and replacing a message", () => {
  expect(clock(7.8)).toBe("0:07");
  expect(clock(760)).toBe("12:40");
  expect(percent(1, 3)).toBe(33);
  expect(percent(0, 0)).toBe(0);
  expect(patch([base, { ...base, id: "m2" }], { ...base, id: "m2", text: "Changed" }).map((msg) => msg.text)).toEqual(["Hello", "Changed"]);
});

import { calendarLink, eventRange, liveLine, mapTiles, metresBetween, pollOptions, pollRows, stillLive } from "./chat-core";

describe("location, poll and event messages", () => {
  const now = new Date("2027-01-02T10:00:00Z").getTime();
  const place = { lat: 9.0765, lng: 7.3986, label: null, address: null };

  test("a live location is live only while the server says so and its time is not up", () => {
    expect(stillLive({ ...place, live: true, liveUntil: "2027-01-02T10:15:00Z" }, now)).toBe(true);
    expect(stillLive({ ...place, live: true, liveUntil: "2027-01-02T09:59:00Z" }, now)).toBe(false);
    expect(stillLive({ ...place, live: false, liveUntil: "2027-01-02T10:15:00Z" }, now)).toBe(false);
    expect(stillLive(place, now)).toBe(false);
    expect(liveLine(place, now)).toBeNull();
    expect(liveLine({ ...place, live: false, liveUntil: "2027-01-02T10:15:00Z" }, now)).toBe("Live location ended");
  });

  test("map tiles cover the whole box with the position at its centre", () => {
    const tiles = mapTiles(9.0765, 7.3986, 15, 244, 130);
    expect(tiles.length).toBeGreaterThan(0);
    expect(Math.min(...tiles.map((tile) => tile.left))).toBeLessThanOrEqual(0);
    expect(Math.max(...tiles.map((tile) => tile.left + 256))).toBeGreaterThanOrEqual(244);
    expect(Math.min(...tiles.map((tile) => tile.top))).toBeLessThanOrEqual(0);
    expect(Math.max(...tiles.map((tile) => tile.top + 256))).toBeGreaterThanOrEqual(130);
    expect(tiles.map((tile) => tile.url)).toEqual(["https://tile.openstreetmap.org/15/17056/15554.png", "https://tile.openstreetmap.org/15/17057/15554.png"]);
    // The whole world at zoom 1 is four tiles around the middle of the box.
    expect(mapTiles(0, 0, 1, 100, 100).map((tile) => [tile.left, tile.top])).toEqual([[-206, -206], [-206, 50], [50, -206], [50, 50]]);
  });

  test("distance is in metres", () => {
    expect(Math.round(metresBetween({ lat: 0, lng: 0 }, { lat: 0, lng: 0.001 }))).toBe(111);
  });

  test("a poll needs different options and always offers one empty row, up to twelve", () => {
    expect(pollOptions([" Yes ", "", "No"])).toEqual({ clean: ["Yes", "No"], repeated: null });
    expect(pollOptions(["Yes", "yes "]).repeated).toBe("yes");
    expect(pollRows(["Yes", "No"])).toEqual(["Yes", "No", ""]);
    expect(pollRows(["Yes", "", ""])).toEqual(["Yes", ""]);
    expect(pollRows(Array.from({ length: 12 }, (_, at) => `o${at}`))).toHaveLength(12);
  });

  test("an event shows its end and opens the calendar with it", () => {
    const start = new Date(2027, 0, 4, 14, 0).toISOString();
    const end = new Date(2027, 0, 4, 16, 0).toISOString();
    expect(eventRange(start, end)).toBe("Mon 4 Jan, 14:00 – 16:00");
    expect(eventRange(start, null)).toBe("Mon 4 Jan, 14:00");
    const link = calendarLink({ name: "Review & plan", description: null, startsAt: "2027-01-04T13:00:00.000Z", endsAt: null, location: "Kano office" });
    expect(link).toContain("text=Review%20%26%20plan");
    expect(link).toContain("dates=20270104T130000Z/20270104T140000Z");
    expect(link).toContain("location=Kano%20office");
  });
});
