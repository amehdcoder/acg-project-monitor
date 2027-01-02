// Calls in Quick view, on the browser's own calling engine.
import type { CallKit, CallStream } from "./call-core";

const supported = typeof window !== "undefined" && typeof window.RTCPeerConnection === "function" && !!navigator.mediaDevices?.getUserMedia;

export const callKit: CallKit | null = supported
  ? {
      createLink: (servers) => new RTCPeerConnection({ iceServers: servers as RTCIceServer[], bundlePolicy: "max-bundle" }) as never,
      description: (init) => new RTCSessionDescription(init as RTCSessionDescriptionInit),
      candidate: (init) => new RTCIceCandidate(init as RTCIceCandidateInit),
      getMedia: async (want) =>
        (await navigator.mediaDevices.getUserMedia({
          audio: want.audio ? { echoCancellation: true, noiseSuppression: true, autoGainControl: true } : false,
          video: want.video ? { facingMode: want.front ? "user" : "environment", width: { ideal: 960 }, height: { ideal: 540 } } : false,
        })) as unknown as CallStream,
      newStream: () => new MediaStream() as unknown as CallStream,
    }
  : null;

export const NativeVideo = null;
export const streamUrl = (_stream: CallStream): string => "";

let tone: { stop: () => void } | null = null;

/** Two notes on and off, the way a phone line rings. */
function play(on: number, off: number): { stop: () => void } | null {
  try {
    const audio = new AudioContext();
    const gain = audio.createGain();
    gain.gain.value = 0;
    gain.connect(audio.destination);
    const notes = [440, 480].map((frequency) => {
      const note = audio.createOscillator();
      note.frequency.value = frequency;
      note.connect(gain);
      note.start();
      return note;
    });
    let sounding = false;
    const flip = () => {
      sounding = !sounding;
      gain.gain.setTargetAtTime(sounding ? 0.06 : 0, audio.currentTime, 0.02);
      timer = setTimeout(flip, sounding ? on : off);
    };
    let timer = setTimeout(flip, 0);
    return {
      stop: () => {
        clearTimeout(timer);
        notes.forEach((note) => note.stop());
        void audio.close();
      },
    };
  } catch {
    return null;
  }
}

const quiet = () => {
  tone?.stop();
  tone = null;
};

export const callSound = {
  routes: false,
  start(_video: boolean, outgoing: boolean) {
    quiet();
    if (outgoing) tone = play(2000, 4000);
  },
  answered: quiet,
  speaker(_on: boolean) {},
  stop: quiet,
  ring() {
    if (!tone) tone = play(900, 1400);
  },
  stopRing: quiet,
};
