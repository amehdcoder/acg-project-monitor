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
