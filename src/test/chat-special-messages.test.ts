import { describe, expect, it } from "vitest";

import { eventIcs, isLive, mapTiles, pollOptions, pollRows } from "@/components/ProjectChat/specialMessages";

describe("chat location, poll and event rules", () => {
  const now = new Date("2027-01-02T10:00:00.000Z").getTime();

  it("a live location is live until its time is up or its sender stopped it", () => {
    expect(isLive({ liveUntil: "2027-01-02T10:15:00.000Z" }, now)).toBe(true);
    expect(isLive({ liveUntil: "2027-01-02T09:59:00.000Z" }, now)).toBe(false);
    expect(isLive({ liveUntil: "2027-01-02T10:15:00.000Z", liveEnded: "2027-01-02T09:58:00.000Z" }, now)).toBe(false);
    expect(isLive({}, now)).toBe(false);
  });

  it("map tiles cover the whole box with the position at its centre", () => {
    const tiles = mapTiles(9.0765, 7.3986, 15, 300, 150);
    expect(Math.min(...tiles.map((tile) => tile.left))).toBeLessThanOrEqual(0);
    expect(Math.max(...tiles.map((tile) => tile.left + 256))).toBeGreaterThanOrEqual(300);
    expect(Math.min(...tiles.map((tile) => tile.top))).toBeLessThanOrEqual(0);
    expect(Math.max(...tiles.map((tile) => tile.top + 256))).toBeGreaterThanOrEqual(150);
    expect(tiles.every((tile) => tile.url.startsWith("https://tile.openstreetmap.org/15/1705"))).toBe(true);
  });

  it("a poll needs different options and always offers one empty row, up to twelve", () => {
    expect(pollOptions([" Yes ", "", "No"])).toEqual({ clean: ["Yes", "No"], repeated: null });
    expect(pollOptions(["Yes", "YES"]).repeated).toBe("YES");
    expect(pollRows(["Yes", "No"])).toEqual(["Yes", "No", ""]);
    expect(pollRows(["Yes", "", ""])).toEqual(["Yes", ""]);
    expect(pollRows(Array.from({ length: 12 }, (_, at) => `o${at}`))).toHaveLength(12);
  });

  it("an event becomes a calendar file; one without an end lasts an hour", () => {
    const ics = eventIcs({ kind: "event", name: "Review, plan", startsAt: "2027-01-04T13:00:00.000Z", location: "Kano office" }, "abc");
    expect(ics).toContain("DTSTART:20270104T130000Z");
    expect(ics).toContain("DTEND:20270104T140000Z");
    expect(ics).toContain("SUMMARY:Review\\, plan");
    expect(ics).toContain("LOCATION:Kano office");
    expect(eventIcs({ kind: "event", name: "x", startsAt: "2027-01-04T13:00:00.000Z", endsAt: "2027-01-04T16:30:00.000Z", cancelled: true }, "abc")).toContain("DTEND:20270104T163000Z\r\n");
  });
});
