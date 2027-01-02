import { describe, expect, it } from "vitest";

import { iceServers, preview, readable } from "./mobile-chat";

const row = (over: Partial<Parameters<typeof readable>[0]>) => ({ message_type: "text", content: "", attachment_type: null, attachment_name: null, ...over });

describe("what a stored chat message reads as on the phone", () => {
  it("shows words as they are", () => {
    expect(readable(row({ content: " Hello team " }))).toEqual({ text: "Hello team", label: null });
  });
  it("names polls, places and events instead of showing their stored data", () => {
    expect(preview(row({ message_type: "poll", content: JSON.stringify({ kind: "poll", question: "Which ward first?", options: ["A", "B"] }) }))).toBe("Poll: Which ward first?");
    expect(preview(row({ message_type: "location", content: JSON.stringify({ kind: "location", lat: 12, lng: 8 }) }))).toBe("Location: A shared place");
    expect(preview(row({ message_type: "event", content: "not json" }))).toBe("Event: An event");
  });
  it("names attachments", () => {
    expect(preview(row({ attachment_type: "audio/aac", attachment_name: "x.aac" }))).toBe("Voice note");
    expect(preview(row({ attachment_type: "image/jpeg" }))).toBe("Photo");
    expect(preview(row({ attachment_type: "application/pdf", attachment_name: "plan.pdf" }))).toBe("File: plan.pdf");
  });
});

describe("the servers a call connects through", () => {
  it("uses public servers alone when no relay is configured", () => {
    expect(iceServers({})).toMatchObject({ relay: false });
    expect(iceServers({ urls: "turn:relay.example:3478", username: "u" }).relay).toBe(false);
  });
  it("adds the relay only when its address, name and secret are all set", () => {
    const ice = iceServers({ urls: "turn:relay.example:3478, turns:relay.example:5349 http://bad", username: "u", credential: "c" });
    expect(ice.relay).toBe(true);
    expect(ice.servers[1]).toEqual({ urls: ["turn:relay.example:3478", "turns:relay.example:5349"], username: "u", credential: "c" });
  });
});

import { chatFileEnding, mentionIds, plainMentions } from "./mobile-chat";

describe("chat messages with mentions and files", () => {
  it("reads a stored mention as @Name and finds who is mentioned", () => {
    const stored = "Thanks @[Bello Musa](bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb), noted";
    expect(plainMentions(stored)).toBe("Thanks @Bello Musa, noted");
    expect(mentionIds(stored)).toEqual(["bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"]);
    expect(readable({ message_type: "text", content: stored, attachment_type: null, attachment_name: null }).text).toBe("Thanks @Bello Musa, noted");
  });
  it("stores a chat file under an ending that matches its type", () => {
    expect(chatFileEnding("Voice note 0.07.m4a", "audio/mp4")).toBe("m4a");
    expect(chatFileEnding("report.final.DOCX", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")).toBe("docx");
    expect(chatFileEnding("no ending", "application/octet-stream")).toBe("bin");
  });
});

import { eventContent, forwardContent, placeContent, placeOf } from "./mobile-chat";

describe("live locations and events", () => {
  const now = new Date("2027-01-02T10:00:00.000Z").getTime();

  it("a live location is live until its time is up or its sender stopped it", () => {
    const stored = JSON.parse(placeContent({ lat: 9.07, lng: 7.39, accuracy: 12.4, liveMinutes: 15 }, now)) as Record<string, unknown>;
    expect(stored["liveUntil"]).toBe("2027-01-02T10:15:00.000Z");
    expect(stored["accuracy"]).toBe(12);
    expect(placeOf(stored, now + 14 * 60_000)?.live).toBe(true);
    expect(placeOf(stored, now + 15 * 60_000)?.live).toBe(false);
    expect(placeOf({ ...stored, liveEnded: "2027-01-02T10:05:00.000Z" }, now + 6 * 60_000)?.live).toBe(false);
  });

  it("an ordinary place is never live and a malformed one is not a place", () => {
    const stored = JSON.parse(placeContent({ lat: 9.07, lng: 7.39 }, now)) as Record<string, unknown>;
    expect(placeOf(stored, now)).toMatchObject({ live: false, liveUntil: null, accuracy: null });
    expect(placeOf({ lat: "9", lng: 7 }, now)).toBeNull();
  });

  it("a forwarded live location becomes the place it was at", () => {
    const live = placeContent({ lat: 9.07, lng: 7.39, liveMinutes: 60, label: "Depot" }, now);
    expect(JSON.parse(forwardContent("location", live))).toEqual({ kind: "location", lat: 9.07, lng: 7.39, label: "Depot" });
    expect(forwardContent("text", "hello")).toBe("hello");
  });

  it("changing an event keeps what the form does not hold and drops an end that is not after the start", () => {
    const changed = JSON.parse(eventContent({ name: "Review", startsAt: "2027-01-04T13:00:00.000Z", endsAt: "2027-01-04T12:00:00.000Z" }, { kind: "event", name: "Old", startsAt: "x", description: "gone", location: "gone", endsAt: "gone", cancelled: true })) as Record<string, unknown>;
    expect(changed).toEqual({ kind: "event", name: "Review", startsAt: "2027-01-04T13:00:00.000Z", cancelled: true });
    const kept = JSON.parse(eventContent({ name: "Review", startsAt: "2027-01-04T13:00:00.000Z", endsAt: "2027-01-04T15:00:00.000Z", location: "Kano" })) as Record<string, unknown>;
    expect(kept["endsAt"]).toBe("2027-01-04T15:00:00.000Z");
    expect(kept["location"]).toBe("Kano");
  });
});
