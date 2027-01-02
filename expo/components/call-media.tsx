import { View } from "react-native";

import type { CallStream } from "@/lib/call-core";
import { NativeVideo, streamUrl } from "@/lib/rtc";

/** A person's picture in a call. `front` puts it above another picture, as the small self view needs. */
export function CallVideo({ stream, streamKey, mirror = false, front = false }: { stream: CallStream; streamKey: number; mirror?: boolean; front?: boolean }) {
  if (!NativeVideo) return <View className="flex-1" />;
  return <NativeVideo key={streamKey} streamURL={streamUrl(stream)} objectFit="cover" mirror={mirror} zOrder={front ? 1 : 0} style={{ flex: 1 }} />;
}

/** On the phone a call's sound plays by itself; only the browser needs an element for it. */
export function CallAudio(_props: { stream: CallStream; streamKey: number; silent: boolean }) {
  return null;
}
