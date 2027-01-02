// Calls on the phone. The calling engine and the call sound controller are native parts that an older installed
// version does not have, so both load only when they are there; without them the call screen says so.
import { NativeModules, Vibration } from "react-native";
import type * as WebRTCModule from "react-native-webrtc";

import type { CallKit, CallStream, CallTrack } from "./call-core";

const WebRTC: typeof WebRTCModule | null = NativeModules?.WebRTCModule ? require("react-native-webrtc") : null;

interface InCallControl {
  start(setup?: { media?: "audio" | "video"; auto?: boolean; ringback?: string }): void;
  stop(setup?: { busytone?: string }): void;
  setForceSpeakerphoneOn(on: boolean): void;
  setKeepScreenOn(on: boolean): void;
  startRingtone(ringtone: string, pattern?: number[], category?: string, seconds?: number): void;
  stopRingtone(): void;
  stopRingback(): void;
}
const InCall: InCallControl | null = NativeModules?.InCallManager ? require("react-native-incall-manager").default : null;

export const callKit: CallKit | null = WebRTC
  ? {
      createLink: (servers) => new WebRTC.RTCPeerConnection({ iceServers: servers, bundlePolicy: "max-bundle" } as never) as never,
      description: (init) => new WebRTC.RTCSessionDescription(init as never),
      candidate: (init) => new WebRTC.RTCIceCandidate(init as never),
      getMedia: async (want) =>
        (await WebRTC.mediaDevices.getUserMedia({
          audio: want.audio,
          video: want.video ? { facingMode: want.front ? "user" : "environment", width: 960, height: 540, frameRate: 30 } : false,
        })) as unknown as CallStream,
      newStream: () => new WebRTC.MediaStream() as unknown as CallStream,
      flip: (track: CallTrack) => {
        const camera = track as CallTrack & { _switchCamera?: () => void };
        if (!camera._switchCamera) return false;
        camera._switchCamera();
        return true;
      },
    }
  : null;

/** The view that draws a stream; null where the calling engine is missing. */
export const NativeVideo = WebRTC?.RTCView ?? null;

export const streamUrl = (stream: CallStream): string => (stream as CallStream & { toURL?: () => string }).toURL?.() ?? "";

let ringing = false;

/** Where the call's sound goes, and the tones around a call. */
export const callSound = {
  /** True when sound can be moved between the earpiece and the loudspeaker. */
  routes: InCall !== null,
  start(video: boolean, outgoing: boolean) {
    InCall?.start({ media: video ? "video" : "audio", ...(outgoing ? { ringback: "_DTMF_" } : {}) });
    InCall?.setKeepScreenOn(true);
  },
  answered() {
    InCall?.stopRingback();
  },
  speaker(on: boolean) {
    InCall?.setForceSpeakerphoneOn(on);
  },
  stop() {
    InCall?.stopRingback();
    InCall?.setKeepScreenOn(false);
    InCall?.stop();
  },
  ring() {
    if (ringing) return;
    ringing = true;
    if (InCall) InCall.startRingtone("_DEFAULT_", [0, 800, 1200], "playback", 45);
    else Vibration.vibrate([0, 800, 1200], true);
  },
  stopRing() {
    if (!ringing) return;
    ringing = false;
    if (InCall) InCall.stopRingtone();
    else Vibration.cancel();
  },
};
