import { createElement, useEffect, useRef } from "react";

import type { CallStream } from "@/lib/call-core";

function useStream(stream: CallStream, streamKey: number) {
  const ref = useRef<HTMLMediaElement | null>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    // A fresh object each time: the browser only looks at a stream's tracks again when the object changes.
    element.srcObject = new MediaStream((stream as unknown as MediaStream).getTracks());
    void element.play().catch(() => undefined);
    return () => {
      element.srcObject = null;
    };
  }, [stream, streamKey]);
  return ref;
}

export function CallVideo({ stream, streamKey, mirror = false }: { stream: CallStream; streamKey: number; mirror?: boolean; front?: boolean }) {
  const ref = useStream(stream, streamKey);
  return createElement("video", {
    ref,
    autoPlay: true,
    playsInline: true,
    muted: true,
    style: { width: "100%", height: "100%", objectFit: "cover", transform: mirror ? "scaleX(-1)" : undefined, display: "block" },
  });
}

export function CallAudio({ stream, streamKey, silent }: { stream: CallStream; streamKey: number; silent: boolean }) {
  const ref = useStream(stream, streamKey);
  return createElement("audio", { ref, autoPlay: true, muted: silent, style: { display: "none" } });
}
