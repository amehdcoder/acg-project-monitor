// The call itself: who is in the room, the link to each of them and what this phone sends. It speaks the same
// messages as the web app's calls (room `webrtc-call-<room>`, event `signal`), so a phone and a browser meet in
// one call. Pure of React and of any platform: the screen gives it a media kit and a way to send messages.

export interface CallTrack {
  kind: string;
  enabled: boolean;
  stop(): void;
}

export interface CallStream {
  getTracks(): CallTrack[];
  getAudioTracks(): CallTrack[];
  getVideoTracks(): CallTrack[];
  addTrack(track: CallTrack): void;
  removeTrack(track: CallTrack): void;
}

interface Sender {
  track: CallTrack | null;
  replaceTrack(track: CallTrack | null): Promise<void> | void;
  /** Where the platform has it: names the stream a later track belongs to, so the other side files it with the rest. */
  setStreams?: ((...streams: CallStream[]) => void) | undefined;
}

interface Transceiver {
  direction: string;
  sender: Sender;
  receiver: { track: CallTrack | null };
}

/** The part of a peer connection the call uses; a browser's and the phone's both fit it. */
export interface CallLink {
  signalingState: string;
  connectionState?: string;
  iceConnectionState: string;
  localDescription: { type: string; sdp: string } | null;
  remoteDescription: unknown;
  onicecandidate: ((event: { candidate: { toJSON(): unknown } | null }) => void) | null;
  ontrack: ((event: { track: CallTrack; streams: CallStream[] }) => void) | null;
  onconnectionstatechange: (() => void) | null;
  oniceconnectionstatechange: (() => void) | null;
  addTrack(track: CallTrack, stream: CallStream): unknown;
  addTransceiver(kind: string, init: { direction: string }): unknown;
  getTransceivers(): Transceiver[];
  createOffer(options?: { iceRestart?: boolean }): Promise<{ type: string; sdp: string }>;
  createAnswer(): Promise<{ type: string; sdp: string }>;
  setLocalDescription(description: unknown): Promise<void>;
  setRemoteDescription(description: unknown): Promise<void>;
  addIceCandidate(candidate: unknown): Promise<void>;
  close(): void;
}

export interface IceServer {
  urls: string[];
  username?: string | undefined;
  credential?: string | undefined;
}

export interface CallKit {
  createLink(servers: IceServer[]): CallLink;
  description(init: { type: string; sdp: string }): unknown;
  candidate(init: unknown): unknown;
  /** Rejects with an Error whose name says why (NotAllowedError, NotFoundError). */
  getMedia(want: { audio: boolean; video: boolean; front: boolean }): Promise<CallStream>;
  newStream(): CallStream;
  /** Turns a running camera track to the other camera in place, when the platform can. */
  flip?: ((track: CallTrack) => boolean) | undefined;
}

export interface Signal {
  type: "offer" | "answer" | "ice-candidate" | "join" | "leave" | "media-state" | "screen-share-permission" | "hand-raise" | "chat-message";
  from: string;
  fromName: string;
  to?: string | undefined;
  sdp?: { type: string; sdp: string } | undefined;
  candidate?: unknown;
  callType?: "voice" | "video" | undefined;
  isMuted?: boolean | undefined;
  isVideoOff?: boolean | undefined;
  isScreenSharing?: boolean | undefined;
  /** Set by the phone app: its calls answer an offer fully, so a phone may be offered to directly. */
  client?: string | undefined;
}

export type CallPhase = "starting" | "waiting" | "connecting" | "live" | "reconnecting" | "ended";

export interface CallPerson {
  id: string;
  name: string;
  stream: CallStream | null;
  /** Changes whenever the stream's tracks do, so a view can redraw. */
  streamKey: number;
  muted: boolean;
  cameraOff: boolean;
  linked: boolean;
}

export interface CallView {
  phase: CallPhase;
  muted: boolean;
  cameraOff: boolean;
  front: boolean;
  local: CallStream | null;
  localKey: number;
  people: CallPerson[];
  /** Something the person should know that does not stop the call, such as a refused microphone. */
  notice: string | null;
  /** When the first person was linked, in milliseconds. */
  since: number | null;
  /** Why the call ended, once it has. */
  ended: string | null;
}

interface Peer {
  id: string;
  name: string;
  link: CallLink;
  stream: CallStream | null;
  streamKey: number;
  muted: boolean;
  cameraOff: boolean;
  linked: boolean;
  phone: boolean;
  closed: boolean;
  /** True while this side waits for an answer to its own offer. */
  offering: boolean;
  repair: ReturnType<typeof setTimeout> | null;
  rebuilds: number;
}

export interface CallOptions {
  kit: CallKit;
  me: { id: string; name: string };
  servers: IceServer[];
  video: boolean;
  send: (signal: Signal) => void;
  onView: (view: CallView) => void;
  /** How long a started call waits for anyone before it ends as unanswered. 0 never ends it. */
  waitMs?: number;
  /** How long a dropped link may recover by itself before it is repaired. */
  graceMs?: number;
}

export const WAIT_MS = 45_000;
const GRACE_MS = 5_000;
const REPAIR_MS = 12_000;

export function mediaNotice(name: string, video: boolean): string {
  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
    return video ? "The microphone and camera are switched off for this app. Others cannot hear or see you until you allow them in Settings." : "The microphone is switched off for this app. Others cannot hear you until you allow it in Settings.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") return "No microphone was found on this device. You can still listen.";
  return "The microphone could not be started. You can still listen.";
}

/** Minutes and seconds of a call, with hours once it has them: 0:07, 12:40, 1:02:03. */
export function clock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

export function phaseLabel(view: Pick<CallView, "phase" | "ended">, joining: boolean): string {
  switch (view.phase) {
    case "starting":
      return "Starting…";
    case "waiting":
      return joining ? "Joining…" : "Ringing…";
    case "connecting":
      return "Connecting…";
    case "reconnecting":
      return "Reconnecting…";
    case "ended":
      return view.ended ?? "Call ended";
    default:
      return "";
  }
}

export class CallEngine {
  private peers = new Map<string, Peer>();
  private waiting = new Map<string, unknown[]>();
  private local: CallStream | null = null;
  private localKey = 0;
  private muted = false;
  private cameraOff: boolean;
  private front = true;
  private notice: string | null = null;
  private since: number | null = null;
  private ended: string | null = null;
  private starting = true;
  private wasLastOut = false;
  private work: Promise<void> = Promise.resolve();
  private waitTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly o: CallOptions) {
    this.cameraOff = !o.video;
  }

  /** Starts the microphone (and the camera on a video call). A refusal is a notice, never a reason not to join. */
  async open(): Promise<void> {
    const { kit, video } = this.o;
    let stream: CallStream | null = null;
    try {
      stream = await kit.getMedia({ audio: true, video, front: true });
    } catch (first) {
      const name = first instanceof Error ? first.name : "";
      if (video) {
        try {
          stream = await kit.getMedia({ audio: true, video: false, front: true });
          this.cameraOff = true;
          this.notice = "The camera could not be started, so you joined with sound only.";
        } catch {
          // Falls through to listening only.
        }
      }
      if (!stream) {
        stream = kit.newStream();
        this.muted = true;
        this.cameraOff = true;
        this.notice = mediaNotice(name, video);
      }
    }
    if (this.ended) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    this.local = stream;
    this.localKey += 1;
    this.starting = false;
    this.publish();
  }

  /** Tells the room this phone has arrived; everyone already there then links to it. */
  announce(): void {
    if (this.ended) return;
    this.send({ type: "join", callType: this.o.video ? "video" : "voice" });
    const wait = this.o.waitMs ?? WAIT_MS;
    if (wait > 0) {
      this.waitTimer = setTimeout(() => {
        if (!this.peers.size && !this.since) this.finish("No answer");
      }, wait);
    }
  }

  receive(signal: Signal): void {
    if (this.ended || !signal || signal.from === this.o.me.id) return;
    if (signal.to && signal.to !== this.o.me.id) return;
    this.work = this.work.then(() => this.handle(signal)).catch(() => undefined);
  }

  toggleMute(): void {
    const track = this.local?.getAudioTracks()[0];
    if (!track) {
      void this.addMicrophone();
      return;
    }
    track.enabled = this.muted;
    this.muted = !this.muted;
    this.send({ type: "media-state", isMuted: this.muted });
    this.publish();
  }

  async toggleCamera(): Promise<void> {
    if (!this.local || this.ended) return;
    if (!this.cameraOff) {
      const track = this.local.getVideoTracks()[0];
      if (track) {
        this.local.removeTrack(track);
        track.stop();
      }
      this.eachVideoSender((sender) => sender.replaceTrack(null));
      this.cameraOff = true;
    } else {
      try {
        const got = await this.o.kit.getMedia({ audio: false, video: true, front: this.front });
        const track = got.getVideoTracks()[0];
        if (!track || this.ended) {
          got.getTracks().forEach((each) => each.stop());
          return;
        }
        this.local.addTrack(track);
        this.eachVideoSender((sender) => sender.replaceTrack(track));
        this.cameraOff = false;
        this.notice = null;
      } catch {
        this.notice = "The camera could not be started. Allow it for this app in Settings.";
      }
    }
    this.localKey += 1;
    this.send({ type: "media-state", isVideoOff: this.cameraOff });
    this.publish();
  }

  async flipCamera(): Promise<void> {
    const current = this.local?.getVideoTracks()[0];
    if (!this.local || !current || this.cameraOff) return;
    if (this.o.kit.flip?.(current)) {
      this.front = !this.front;
      this.publish();
      return;
    }
    try {
      const got = await this.o.kit.getMedia({ audio: false, video: true, front: !this.front });
      const track = got.getVideoTracks()[0];
      if (!track) return;
      this.local.removeTrack(current);
      current.stop();
      this.local.addTrack(track);
      this.eachVideoSender((sender) => sender.replaceTrack(track));
      this.front = !this.front;
      this.localKey += 1;
      this.publish();
    } catch {
      // The camera in use keeps running.
    }
  }

  /** Leaves the call and frees the microphone and camera. Safe to call twice. */
  leave(why = "Call ended"): void {
    if (!this.ended) this.send({ type: "leave" });
    this.finish(why);
  }

  /**
   * True only when this phone was linked to the call and everyone else then left it. A phone that never got in, or
   * lost its connection, says nothing about who is still talking.
   */
  get lastOut(): boolean {
    return this.wasLastOut;
  }

  private finish(why: string): void {
    if (this.ended) return;
    this.ended = why;
    if (this.waitTimer) clearTimeout(this.waitTimer);
    this.peers.forEach((peer) => this.close(peer));
    this.peers.clear();
    this.waiting.clear();
    this.local?.getTracks().forEach((track) => track.stop());
    this.publish();
  }

  private send(signal: Omit<Signal, "from" | "fromName" | "client">): void {
    try {
      this.o.send({ ...signal, from: this.o.me.id, fromName: this.o.me.name, client: "phone" });
    } catch {
      // A message that could not leave is made up for by the repair timers.
    }
  }

  private async handle(signal: Signal): Promise<void> {
    const id = signal.from;
    const name = signal.fromName || "Team member";
    const known = this.peers.get(id);
    if (known && signal.client === "phone") known.phone = true;
    switch (signal.type) {
      case "join": {
        // A browser only sends its media when it is the one offering, so it is asked to offer; a phone answers fully.
        if (signal.to || signal.client === "phone") await this.offer(id, name, signal);
        else this.send({ type: "join", to: id, callType: this.o.video ? "video" : "voice" });
        return;
      }
      case "offer": {
        if (signal.sdp) await this.answer(id, name, signal);
        return;
      }
      case "answer": {
        if (!known || known.closed || !signal.sdp || known.link.signalingState !== "have-local-offer") return;
        await known.link.setRemoteDescription(this.o.kit.description(signal.sdp));
        known.offering = false;
        await this.flush(known);
        return;
      }
      case "ice-candidate": {
        if (!signal.candidate) return;
        if (known && !known.closed && known.link.remoteDescription) {
          await known.link.addIceCandidate(this.o.kit.candidate(signal.candidate)).catch(() => undefined);
        } else {
          const held = this.waiting.get(id) ?? [];
          held.push(signal.candidate);
          this.waiting.set(id, held.slice(-60));
        }
        return;
      }
      case "leave": {
        if (!known) return;
        this.close(known);
        this.peers.delete(id);
        this.waiting.delete(id);
        if (!this.peers.size && this.since) {
          this.wasLastOut = true;
          this.finish("Call ended");
        }
        else this.publish();
        return;
      }
      case "media-state": {
        if (!known) return;
        if (typeof signal.isMuted === "boolean") known.muted = signal.isMuted;
        if (typeof signal.isVideoOff === "boolean") known.cameraOff = signal.isVideoOff;
        if (signal.isScreenSharing === true) known.cameraOff = false;
        this.publish();
        return;
      }
      default:
        return;
    }
  }

  private create(id: string, name: string, signal?: Signal): Peer {
    const old = this.peers.get(id);
    if (old) this.close(old);
    const link = this.o.kit.createLink(this.o.servers);
    const peer: Peer = {
      id,
      name,
      link,
      stream: null,
      streamKey: 0,
      muted: old?.muted ?? false,
      cameraOff: old?.cameraOff ?? (signal?.callType ? signal.callType === "voice" : !this.o.video),
      linked: false,
      phone: old?.phone === true || signal?.client === "phone",
      closed: false,
      offering: false,
      repair: null,
      rebuilds: old?.rebuilds ?? 0,
    };
    link.onicecandidate = (event) => {
      if (event.candidate && !peer.closed) this.send({ type: "ice-candidate", to: id, candidate: event.candidate.toJSON() });
    };
    link.ontrack = (event) => {
      if (peer.closed) return;
      // A browser's tracks can arrive without a stream of their own, so each person's are gathered into one.
      const own = event.streams[0];
      if (own) peer.stream = own;
      else {
        if (!peer.stream) peer.stream = this.o.kit.newStream();
        if (!peer.stream.getTracks().includes(event.track)) peer.stream.addTrack(event.track);
      }
      peer.streamKey += 1;
      this.publish();
    };
    const watch = () => this.health(peer);
    link.onconnectionstatechange = watch;
    link.oniceconnectionstatechange = watch;
    this.peers.set(id, peer);
    if (this.waitTimer) clearTimeout(this.waitTimer);
    // A link that never comes up is repaired like one that dropped.
    this.armRepair(peer, REPAIR_MS);
    return peer;
  }

  private async offer(id: string, name: string, signal: Signal): Promise<void> {
    if (!this.local) return;
    const peer = this.create(id, name, signal);
    for (const kind of ["audio", "video"]) {
      const track = this.local.getTracks().find((each) => each.kind === kind);
      if (track) peer.link.addTrack(track, this.local);
      else peer.link.addTransceiver(kind, { direction: "sendrecv" });
    }
    peer.offering = true;
    this.publish();
    const offer = await peer.link.createOffer();
    await peer.link.setLocalDescription(offer);
    if (!peer.closed) this.send({ type: "offer", to: id, sdp: plain(peer.link.localDescription ?? offer) });
  }

  private async answer(id: string, name: string, signal: Signal): Promise<void> {
    if (!this.local || !signal.sdp) return;
    let peer = this.peers.get(id);
    // Two phones that offered each other at once: the lower id's offer stands, the other side starts over and answers.
    if (peer && !peer.closed && peer.link.signalingState === "have-local-offer" && this.o.me.id < id) return;
    const renewing = !!peer && !peer.closed && peer.link.signalingState === "stable" && !!peer.link.remoteDescription;
    if (!renewing) {
      peer = this.create(id, name, signal);
      // Tracks added before the offer is read take the offer's own slots, so this side is heard and seen too.
      for (const track of this.local.getTracks()) peer.link.addTrack(track, this.local);
    }
    const target = peer as Peer;
    await target.link.setRemoteDescription(this.o.kit.description(signal.sdp));
    if (!renewing) {
      // A slot this side has nothing for yet is still opened, so the camera can be switched on later without a new offer.
      for (const slot of target.link.getTransceivers()) {
        if (!slot.sender.track && slot.direction !== "sendrecv") {
          try {
            slot.direction = "sendrecv";
            slot.sender.setStreams?.(this.local);
          } catch {
            // The slot stays receive-only.
          }
        }
      }
    }
    await this.flush(target);
    const reply = await target.link.createAnswer();
    await target.link.setLocalDescription(reply);
    if (!target.closed) this.send({ type: "answer", to: id, sdp: plain(target.link.localDescription ?? reply) });
    this.publish();
  }

  private async flush(peer: Peer): Promise<void> {
    const held = this.waiting.get(peer.id) ?? [];
    this.waiting.delete(peer.id);
    for (const candidate of held) await peer.link.addIceCandidate(this.o.kit.candidate(candidate)).catch(() => undefined);
  }

  private health(peer: Peer): void {
    if (peer.closed || this.ended) return;
    const state = peer.link.connectionState ?? peer.link.iceConnectionState;
    const ice = peer.link.iceConnectionState;
    const up = state === "connected" || state === "completed" || ice === "connected" || ice === "completed";
    const down = state === "failed" || ice === "failed";
    if (up && !down) {
      if (peer.repair) clearTimeout(peer.repair);
      peer.repair = null;
      peer.rebuilds = 0;
      if (!peer.linked) {
        peer.linked = true;
        if (!this.since) this.since = Date.now();
        // What this side is sending, for a person who joined after the last change.
        this.send({ type: "media-state", to: peer.id, isMuted: this.muted, isVideoOff: this.cameraOff });
      }
    } else if (down || state === "disconnected" || ice === "disconnected") {
      peer.linked = false;
      this.armRepair(peer, down ? 0 : (this.o.graceMs ?? GRACE_MS));
    }
    this.publish();
  }

  private armRepair(peer: Peer, delay: number): void {
    if (peer.repair) clearTimeout(peer.repair);
    peer.repair = setTimeout(() => {
      peer.repair = null;
      if (peer.closed || this.ended || peer.linked) return;
      this.work = this.work.then(() => this.repair(peer)).catch(() => undefined);
    }, delay);
  }

  /** Brings a dropped link back: first a fresh path on the same link, then a new link altogether. */
  private async repair(peer: Peer): Promise<void> {
    if (peer.closed || this.ended || peer.linked) return;
    peer.rebuilds += 1;
    if (peer.rebuilds > 6) {
      this.close(peer);
      this.peers.delete(peer.id);
      if (!this.peers.size) this.finish(this.since ? "The connection was lost" : "Could not connect");
      else this.publish();
      return;
    }
    // Between two phones only one side repairs at first, so they do not offer each other at once.
    const mine = !peer.phone || this.o.me.id < peer.id || peer.rebuilds > 2;
    if (mine && peer.rebuilds === 1 && peer.link.signalingState === "stable" && peer.link.remoteDescription) {
      try {
        peer.offering = true;
        const offer = await peer.link.createOffer({ iceRestart: true });
        await peer.link.setLocalDescription(offer);
        this.send({ type: "offer", to: peer.id, sdp: plain(peer.link.localDescription ?? offer) });
      } catch {
        // The next round builds a new link.
      }
    } else if (mine) {
      if (peer.phone) await this.offer(peer.id, peer.name, { type: "join", from: peer.id, fromName: peer.name, client: "phone" });
      else {
        const fresh = this.create(peer.id, peer.name);
        fresh.rebuilds = peer.rebuilds;
        this.send({ type: "join", to: peer.id, callType: this.o.video ? "video" : "voice" });
        this.publish();
        return;
      }
    }
    const next = this.peers.get(peer.id);
    if (next && !next.linked) this.armRepair(next, REPAIR_MS);
    this.publish();
  }

  private close(peer: Peer): void {
    peer.closed = true;
    if (peer.repair) clearTimeout(peer.repair);
    peer.link.onicecandidate = null;
    peer.link.ontrack = null;
    peer.link.onconnectionstatechange = null;
    peer.link.oniceconnectionstatechange = null;
    try {
      peer.link.close();
    } catch {
      // Already closed.
    }
  }

  private eachVideoSender(use: (sender: Sender) => Promise<void> | void): void {
    this.peers.forEach((peer) => {
      if (peer.closed) return;
      for (const slot of peer.link.getTransceivers()) {
        if ((slot.receiver.track?.kind ?? slot.sender.track?.kind) !== "video") continue;
        try {
          void Promise.resolve(use(slot.sender)).catch(() => undefined);
        } catch {
          // This person keeps what they had.
        }
      }
    });
  }

  private async addMicrophone(): Promise<void> {
    if (!this.local) return;
    try {
      const got = await this.o.kit.getMedia({ audio: true, video: false, front: true });
      const track = got.getAudioTracks()[0];
      if (!track) return;
      this.local.addTrack(track);
      this.peers.forEach((peer) => {
        const slot = peer.link.getTransceivers().find((each) => (each.receiver.track?.kind ?? each.sender.track?.kind) === "audio");
        if (slot) void Promise.resolve(slot.sender.replaceTrack(track)).catch(() => undefined);
      });
      this.muted = false;
      this.notice = null;
      this.localKey += 1;
      this.send({ type: "media-state", isMuted: false });
    } catch (error) {
      this.notice = mediaNotice(error instanceof Error ? error.name : "", false);
    }
    this.publish();
  }

  private publish(): void {
    const people = [...this.peers.values()].map((peer) => ({ id: peer.id, name: peer.name, stream: peer.stream, streamKey: peer.streamKey, muted: peer.muted, cameraOff: peer.cameraOff, linked: peer.linked }));
    const linked = people.some((person) => person.linked);
    const phase: CallPhase = this.ended ? "ended" : this.starting ? "starting" : linked ? "live" : !people.length ? "waiting" : this.since ? "reconnecting" : "connecting";
    this.o.onView({ phase, muted: this.muted, cameraOff: this.cameraOff, front: this.front, local: this.local, localKey: this.localKey, people, notice: this.notice, since: this.since, ended: this.ended });
  }
}

/** A description as plain data, whatever object the platform hands back. */
function plain(description: { type: string; sdp: string }): { type: string; sdp: string } {
  return { type: description.type, sdp: description.sdp };
}
