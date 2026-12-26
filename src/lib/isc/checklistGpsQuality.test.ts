import { describe, expect, it } from "vitest";
import { analyseChecklistGps, parseGps, sharedCommunityPoints, type GpsInput } from "./checklistGpsQuality";
import type { AdminBoundary } from "@/lib/microplanning/nigeriaAdminBoundaries";

const box = (state: string, lga: string, w: number, s: number, e: number, n: number) => ({
  type: "Feature", properties: { state, lga }, geometry: { type: "Polygon", coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] },
}) as unknown as AdminBoundary;
const lgas = [box("Kano", "Dala", 8, 12, 8.5, 12.5), box("Kano", "Fagge", 8.5, 12, 9, 12.5), box("Jigawa", "Dutse", 9, 11.5, 10, 12.5)];
const input = (id: string, gps: unknown, lga = "Dala", state = "Kano"): GpsInput =>
  ({ id, source: "household", name: id, state, lga, ward: "", collector: "Amina", date: "", gps });

describe("checklist GPS quality", () => {
  it("identifies distinct communities sharing GPS without treating repeat visits as another community", () => {
    const community = (id: string, name: string, lga = "Dala", gps = "12.2 8.2"): GpsInput => ({ ...input(id, gps, lga), source: "community", name });
    const groups = sharedCommunityPoints([
      community("a", "Kofar"), community("b", " kofar "), community("c", "Sabon"),
      community("d", "Kofar", "Fagge"), community("e", "Elsewhere", "Dala", "12.3 8.3"),
      input("household", "12.2 8.2"), community("missing", "Missing", "Dala", ""),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.visits).toBe(4);
    expect(groups[0]!.communities).toHaveLength(3);
    expect(groups[0]!.communities.find((c) => c.name === "Kofar" && c.lga === "Dala")?.visits).toBe(2);
  });
  it("does not label repeated visits to the same community as shared-community GPS", () => {
    expect(sharedCommunityPoints(["a", "b"].map((id) => ({ ...input(id, "12.2 8.2"), source: "community" as const, name: "Kofar" })))).toEqual([]);
  });
  it("reads Kobo geopoints with accuracy", () => {
    expect(parseGps("12.1 8.2 400 75")).toEqual({ lat: 12.1, lng: 8.2, accuracy: 75 });
    expect(parseGps("0 0")).toBeNull();
  });
  it("flags points outside the recorded LGA, State and Nigeria", () => {
    const r = analyseChecklistGps([
      input("ok", "12.1 8.1"), input("lga", "12.1 8.7"), input("state", "12.1 9.5"), input("ng", "5 3"), input("missing", ""),
    ], lgas);
    const flag = (id: string) => r.rows.find((x) => x.id === id)?.primary;
    expect(flag("ok")).toBeUndefined();
    expect(flag("lga")).toBe("other_lga");
    expect(flag("state")).toBe("other_state");
    expect(flag("ng")).toBe("outside_nigeria");
    expect(r.missing).toBe(1);
    expect(r.clean).toBe(1);
  });
  it("flags records captured at the same point and swapped coordinates", () => {
    const r = analyseChecklistGps([input("a", "12.2 8.2"), input("b", "12.2 8.2"), input("c", "8.2 12.2"), input("d", "12.3 8.3 0 120")], lgas);
    expect(r.counts.same_point).toBe(2);
    expect(r.samePoints[0]!.count).toBe(2);
    expect(r.rows.find((x) => x.id === "c")?.primary).toBe("swapped");
    expect(r.rows.find((x) => x.id === "d")?.primary).toBe("low_accuracy");
  });
});
