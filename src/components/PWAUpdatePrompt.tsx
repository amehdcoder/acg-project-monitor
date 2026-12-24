import { useEffect, useState } from "react";
import { flushSync } from 'react-dom';
import { toast } from "sonner";
import AppUpdateNotification from "@/components/AppUpdateNotification";
import {
  hardReloadToLatest,
  shouldSkipServiceWorker,
  startAppUpdatePolling,
  subscribeToAppUpdates,
  getAppUpdateState,
} from "@/lib/appUpdateManager";
import { hasActiveUserFormProgress } from "@/lib/formProgressPersistence";

// The offline app-shell worker is no longer built, so there is nothing to
// register here. Update detection continues through the /version.json polling
// in appUpdateManager.
const PWAUpdatePrompt = () => {
  const [updateState, setUpdateState] = useState(getAppUpdateState());
  const [isUpdating, setIsUpdating] = useState(false);
  const [activeFormProgress, setActiveFormProgress] = useState(false);
  // Build id the user explicitly dismissed the top banner for. The banner stays
  // hidden for that build; a genuinely NEW build resets it and shows again.
  const [dismissedBuild, setDismissedBuild] = useState("");

  useEffect(() => {
    if (!shouldSkipServiceWorker || !navigator.serviceWorker) return;
    void navigator.serviceWorker.getRegistrations().then(registrations => Promise.all(registrations.filter(r => [r.active, r.waiting, r.installing].some(w => w && new URL(w.scriptURL).pathname === '/sw.js')).map(r => r.unregister())));
  }, []);
  useEffect(() => subscribeToAppUpdates(() => setUpdateState(getAppUpdateState())), []);
  useEffect(() => startAppUpdatePolling(), []);
  useEffect(() => {
    const refresh = () => setActiveFormProgress(hasActiveUserFormProgress());
    refresh();
    const id = setInterval(refresh, 3000);
    window.addEventListener("storage", refresh);
    window.addEventListener("amehnities:form-progress-changed", refresh);
    window.addEventListener("amehnities:before-silent-update", refresh);
    return () => {
      clearInterval(id);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("amehnities:form-progress-changed", refresh);
      window.removeEventListener("amehnities:before-silent-update", refresh);
    };
  }, []);

  const handleUpdate = async () => {
    if (isUpdating || getAppUpdateState().status === "updating") return;
    flushSync(() => setIsUpdating(true));
    try {
      const applied = await hardReloadToLatest();
      if (!applied) toast.error(getAppUpdateState().error || "Couldn't update. Please try again.");
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <>
      {updateState.updateAvailable && !activeFormProgress && dismissedBuild !== updateState.latestBuildId && (
        <AppUpdateNotification
          error={updateState.error}
          isUpdating={isUpdating || updateState.status === "updating"}
          onUpdate={handleUpdate}
          onDismissBanner={() => {
            setDismissedBuild(updateState.latestBuildId);
          }}
        />
      )}
    </>
  );
};

export default PWAUpdatePrompt;
