// Keeps what is on screen in step with the server while the app is open: a quiet read when the app comes back to
// the front, then regularly, and sooner after a read that got no answer, so new data arrives shortly after the
// connection does. Nothing is sent and no form is downloaded here: those stay the person's own choice.
import { useEffect } from "react";
import { AppState } from "react-native";

import { refreshSaved } from "./saved";
import { CHECK_EVERY, nextCheck } from "./saved-core";

const inFront = () => AppState.currentState !== "background" && AppState.currentState !== "inactive";

export function useFreshness(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const plan = (ms: number) => {
      clearTimeout(timer);
      if (!stopped && inFront()) timer = setTimeout(() => void check(), ms);
    };
    const check = async () => {
      const answered = await refreshSaved();
      plan(nextCheck(answered));
    };
    const watching = AppState.addEventListener("change", (state) => {
      if (state === "active") void check();
      else clearTimeout(timer);
    });
    plan(CHECK_EVERY);
    return () => {
      stopped = true;
      clearTimeout(timer);
      watching.remove();
    };
  }, [enabled]);
}
