import { describe, expect, test } from "bun:test";

import { CallEngine, clock, mediaNotice, type CallKit, type CallLink, type CallStream, type CallTrack, type CallView, type Signal } from "./call-core";

const track = (kind: string): CallTrack => ({ kind, enabled: true, stop() {} });
function stream(tracks: CallTrack[] = []): CallStream {
  return {
    getTracks: () => tracks,
    getAudioTracks: () => tracks.filter((each) => each.kind === "audio"),
    getVideoTracks: () => tracks.filter((each) => each.kind === "video"),
    addTrack: (each) => void tracks.push(each),
    removeTrack: (each) => void tracks.splice(tracks.indexOf(each), 1),
  };
}
function link(): CallLink & { added: string[] } {
  const self = {
    added: [] as string[],
    signalingState: "stable",
    iceConnectionState: "new",
    localDescription: null as { type: string; sdp: string } | null,
    remoteDescription: null as unknown,
    onicecandidate: null,
    ontrack: null,
    onconnectionstatechange: null,
    oniceconnectionstatechange: null,
    addTrack: (each: CallTrack) => void self.added.push(each.kind),
    addTransceiver: (kind: string) => void self.added.push(`slot:${kind}`),
    getTransceivers: () => [],
    createOffer: async () => ({ type: "offer", sdp: "o" }),
    createAnswer: async () => ({ type: "answer", sdp: "a" }),
    setLocalDescription: async (description: unknown) => {
      self.localDescription = description as { type: string; sdp: string };
      if (self.localDescription.type === "offer") self.signalingState = "have-local-offer";
    },
    setRemoteDescription: async (description: unknown) => {
      self.remoteDescription = description;
      self.signalingState = "stable";
    },
    addIceCandidate: async () => {},
    close() {},
  };
  return self as unknown as CallLink & { added: string[] };
}

function room(video: boolean, media: "ok" | "refused" = "ok") {
  const sent: Signal[] = [];
  const links: (CallLink & { added: string[] })[] = [];
  let view: CallView | null = null;
  const kit: CallKit = {
    createLink: () => {
      const made = link();
      links.push(made);
      return made;
    },
    description: (init) => init,
    candidate: (init) => init,
    getMedia: async (want) => {
      if (media === "refused") throw Object.assign(new Error("no"), { name: "NotAllowedError" });
      return stream([...(want.audio ? [track("audio")] : []), ...(want.video ? [track("video")] : [])]);
    },
    newStream: () => stream(),
  };
  const engine = new CallEngine({ kit, me: { id: "m", name: "Me" }, servers: [], video, send: (signal) => void sent.push(signal), onView: (next) => (view = next), waitMs: 0 });
  const settle = () => new Promise((done) => setTimeout(done, 5));
  return { engine, sent, links, view: () => view as CallView | null, settle };
}

describe("joining a call", () => {
  test("a browser that joins is asked to offer, so its sound and picture reach the phone", async () => {
    const r = room(true);
    await r.engine.open();
    r.engine.announce();
    r.engine.receive({ type: "join", from: "w", fromName: "Web" });
    await r.settle();
    expect(r.sent.map((each) => `${each.type}>${each.to ?? "all"}`)).toEqual(["join>all", "join>w"]);
    expect(r.links.length).toBe(0);
    r.engine.leave();
  });
  test("a phone that joins is offered to, with a slot kept for the camera on a voice call", async () => {
    const r = room(false);
    await r.engine.open();
    r.engine.receive({ type: "join", from: "p", fromName: "Phone", client: "phone" });
    await r.settle();
    expect(r.links[0]?.added).toEqual(["audio", "slot:video"]);
    expect(r.sent.at(-1)?.type).toBe("offer");
    expect(r.view()?.phase).toBe("connecting");
    r.engine.leave();
  });
  test("an offer is answered with this phone's own tracks", async () => {
    const r = room(true);
    await r.engine.open();
    r.engine.receive({ type: "offer", from: "w", fromName: "Web", to: "m", sdp: { type: "offer", sdp: "x" } });
    await r.settle();
    expect(r.links[0]?.added).toEqual(["audio", "video"]);
    expect(r.sent.at(-1)).toMatchObject({ type: "answer", to: "w", client: "phone" });
    r.engine.leave();
  });
  test("a refused microphone still joins, muted, and says why", async () => {
    const r = room(false, "refused");
    await r.engine.open();
    expect(r.view()).toMatchObject({ muted: true, phase: "waiting" });
    expect(r.view()?.notice).toBe(mediaNotice("NotAllowedError", false));
    r.engine.leave();
    expect(r.view()?.phase).toBe("ended");
  });
});

test("only the last person out of a linked call closes it for the group", async () => {
  const early = room(true);
  await early.engine.open();
  early.engine.leave();
  expect(early.engine.lastOut).toBe(false);

  const r = room(true);
  await r.engine.open();
  r.engine.receive({ type: "offer", from: "w", fromName: "Web", to: "m", sdp: { type: "offer", sdp: "x" } });
  await r.settle();
  const made = r.links[0] as unknown as { iceConnectionState: string; oniceconnectionstatechange: (() => void) | null };
  made.iceConnectionState = "connected";
  made.oniceconnectionstatechange?.();
  r.engine.receive({ type: "leave", from: "w", fromName: "Web" });
  await r.settle();
  expect(r.view()?.phase).toBe("ended");
  expect(r.engine.lastOut).toBe(true);
});

test("call clock", () => {
  expect([clock(7), clock(760), clock(3723)]).toEqual(["0:07", "12:40", "1:02:03"]);
});
