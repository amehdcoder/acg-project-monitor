import { useCallback, useEffect, useRef, useState } from "react";
import { getWarmFix } from "@/lib/gps/gpsWarmer";
import { captureEyeGps, EyeGpsError, eyeGpsFailureMessage } from "@/lib/eyeReport/gpsCapture";
import type { EyeGps } from "@/lib/eyeReport/gps";

const embedded = () => { try { return window.self !== window.top; } catch { return true; } };

/**
 * Owns the capture for the whole report form, so a fix that arrives after the reporter has moved to
 * another step is still kept. Every improving fix is handed to `onFix` as it arrives.
 */
export function useEyeGpsCapture(onFix: (gps: EyeGps) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  const handler = useRef(onFix);
  handler.current = onFix;
  const cancel = useCallback(() => { controller.current?.abort(); controller.current = null; setBusy(false); }, []);
  const capture = useCallback(() => {
    controller.current?.abort();
    const run = new AbortController();
    controller.current = run;
    setBusy(true); setError("");
    captureEyeGps({ signal: run.signal, warmFix: getWarmFix, onProgress: (gps) => { if (!run.signal.aborted) handler.current(gps); } })
      .then((gps) => { if (!run.signal.aborted) handler.current(gps); })
      .catch((e) => {
        if (run.signal.aborted) return;
        setError(eyeGpsFailureMessage(e instanceof EyeGpsError ? e.reason : "timeout", embedded()));
      })
      .finally(() => { if (controller.current === run) { controller.current = null; setBusy(false); } });
  }, []);
  useEffect(() => () => { controller.current?.abort(); }, []);
  return { busy, error, capture, cancel };
}
