import { describe, expect, it } from "vitest";
import { managedGoogleMapsUrl } from "./googleMapsLoader";
describe("authorized Google Maps loader configuration", () => {
  it("requires the connected browser credential and uses callback-driven async loading with tracking", () => {
    const url = new URL(managedGoogleMapsUrl("test-browser-key", "test-channel"));
    expect(url.origin).toBe("https://maps.googleapis.com");
    expect(url.searchParams.get("key")).toBe("test-browser-key");
    expect(url.searchParams.get("loading")).toBe("async");
    expect(url.searchParams.get("callback")).toBe("__amehnitiesManagedMapsReady");
    expect(url.searchParams.get("channel")).toBe("test-channel");
    expect(url.searchParams.has("libraries")).toBe(false);
  });
  it("rejects missing credentials instead of silently using an unrelated legacy key", () => {
    expect(() => managedGoogleMapsUrl("", "")).toThrow("connection unavailable");
    expect(new URL(managedGoogleMapsUrl("test-browser-key", "")).searchParams.get("channel")).toBe("gmp_lovable_agentskills_v1");
  });
});