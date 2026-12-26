import { useEffect, useMemo, useState } from "react";
import { emptyChecklistLocationAuditReport } from "@/lib/isc/checklistLocationAudit";
import type {
  ChecklistLocationAuditInput,
  ChecklistLocationAuditReport,
} from "@/lib/isc/checklistLocationAudit";

export type LocationAuditStatus = "idle" | "loading" | "ready" | "error";
const EMPTY_REPORT: ChecklistLocationAuditReport = emptyChecklistLocationAuditReport();

/** A failed audit never removes or blocks ordinary map evidence. */
export function useChecklistLocationAudit(inputs: ChecklistLocationAuditInput[]) {
  const [report, setReport] = useState<ChecklistLocationAuditReport>(EMPTY_REPORT);
  const [status, setStatus] = useState<LocationAuditStatus>(inputs.length ? "loading" : "idle");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let live = true;
    let settled = false;
    let worker: Worker | undefined;
    let watchdog: ReturnType<typeof setTimeout> | undefined;
    setReport(EMPTY_REPORT);
    setError("");
    if (!inputs.length) {
      setStatus("idle");
      return () => { live = false; };
    }
    setStatus("loading");
    const stop = () => {
      if (watchdog) clearTimeout(watchdog);
      if (worker) {
        worker.onmessage = null;
        worker.onerror = null;
        worker.terminate();
      }
    };
    const fail = (message: string) => {
      if (!live || settled) return;
      settled = true;
      setError(message);
      setStatus("error");
      stop();
    };
    try {
      worker = new Worker(new URL("./checklistMapAudit.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (event: MessageEvent<{ report?: ChecklistLocationAuditReport | undefined; error?: string | undefined }>) => {
        if (!live || settled) return;
        const next = event.data.report;
        if (!next || !Array.isArray(next.findings) || !Array.isArray(next.clusters)) {
          fail(event.data.error || "The location audit returned an unreadable result.");
          return;
        }
        settled = true;
        setReport(next);
        setStatus("ready");
        stop();
      };
      worker.onerror = (event) => {
        event.preventDefault();
        fail("The location audit could not finish. Maps remain available; retry the audit when connected.");
      };
      watchdog = setTimeout(() => fail("The location audit took too long. Maps remain available; retry the audit."), 60000);
      worker.postMessage(inputs);
    } catch {
      fail("The location audit could not start. Maps remain available; retry the audit.");
    }
    return () => { live = false; settled = true; stop(); };
  }, [inputs, retry]);

  const byId = useMemo(() => Object.fromEntries(report.findings.map((finding) => [finding.id, finding])), [report.findings]);
  return { report, byId, status, error, retry: () => setRetry((value) => value + 1) };
}
