import { useEffect, useState } from "react";
import { ArrowLeft, FileText, Clock, CheckCircle2, MapPin, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { formatDistanceToNow, format } from "date-fns";
import type { SavedFormEntry } from "@/lib/savedForms";
import type { Question } from "@/components/FormBuilder/types";
import MediaAttachment from "@/components/DataAnalytics/MediaAttachment";
import { listSyncAuditForForm, type SyncAuditEntry } from "@/lib/syncAuditLog";

const AUDIT_LABEL: Record<string, string> = {
  created: "Created",
  edited: "Edited",
  queued: "Queued for sync",
  synced: "Synced to server",
  sync_failed: "Sync failed",
};

interface SentFormViewerProps {
  entry: SavedFormEntry;
  onClose: () => void;
}

const formatValue = (q: Question, value: any): string => {
  if (value === undefined || value === null || value === "") return "—";
  // Resolve option labels for choice questions.
  if (q.options && q.options.length > 0) {
    const map = new Map(q.options.map((o) => [o.id, o.label]));
    if (Array.isArray(value)) {
      return value.map((v) => map.get(v) || String(v)).join(", ");
    }
    return map.get(value) || String(value);
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return "—";
    return value.map((v) => (typeof v === "object" ? JSON.stringify(v) : String(v))).join(", ");
  }
  if (typeof value === "object") {
    if ("lat" in value && "lng" in value) {
      return `${value.lat}, ${value.lng}`;
    }
    return JSON.stringify(value);
  }
  return String(value);
};

const isMedia = (q: Question) =>
  ["image", "audio", "video", "file", "signature"].includes(q.type as string);

interface DisplayRow {
  key: string;
  q: Question;
  value: any;
  context?: string | undefined;
}

const SentFormViewer = ({ entry, onClose }: SentFormViewerProps) => {
  const responses = entry.responses || {};
  const keep = (q: Question) => q.type !== "note" && q.type !== "calculate";

  const [auditTrail, setAuditTrail] = useState<SyncAuditEntry[]>([]);
  useEffect(() => {
    let active = true;
    void listSyncAuditForForm(entry.id).then((rows) => {
      if (active) setAuditTrail(rows);
    });
    return () => {
      active = false;
    };
  }, [entry.id]);

  const capturedAt = entry.finalizedAt || entry.createdAt || null;


  // Flatten top-level questions AND questions nested inside normal/repeat
  // groups so every answered and unanswered field is displayed.
  const rows: DisplayRow[] = [];

  (entry.questions || []).filter(keep).forEach((q) => {
    rows.push({ key: q.id, q, value: responses[q.id] });
  });

  (entry.groups || []).forEach((group) => {
    const groupQuestions = (group.questions || []).filter(keep);
    if (group.repeat) {
      // Determine how many iterations were captured for this repeat group.
      let maxIter = 1;
      groupQuestions.forEach((q) => {
        Object.keys(responses).forEach((k) => {
          const m = k.match(new RegExp(`^${q.id}__(\\d+)$`));
          if (m) maxIter = Math.max(maxIter, parseInt(m[1]!, 10) + 1);
        });
      });
      for (let i = 0; i < maxIter; i++) {
        groupQuestions.forEach((q) => {
          const iterKey = `${q.id}__${i}`;
          const value = iterKey in responses ? responses[iterKey] : responses[q.id];
          rows.push({
            key: iterKey,
            q,
            value,
            context: `${group.label || "Repeat group"} · #${i + 1}`,
          });
        });
      }
    } else {
      groupQuestions.forEach((q) => {
        rows.push({
          key: q.id,
          q,
          value: responses[q.id],
          context: group.label || undefined,
        });
      });
    }
  });


  return (
    <div className="flex min-h-full flex-col bg-background">
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-border bg-card px-4 py-3 sticky top-0 z-20">
        <Button variant="ghost" size="icon" onClick={onClose}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="flex h-10 w-10 items-center justify-center rounded-xl text-white shrink-0 bg-[#7C5CFF]">
          <FileText className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-lg font-bold text-foreground leading-tight truncate">
            {entry.formName}
          </h1>
          <p className="text-xs text-muted-foreground truncate">Read-only · Sent submission</p>
        </div>
        <Badge variant="outline" className="border-[#7C5CFF] text-[#7C5CFF] shrink-0">
          <CheckCircle2 className="mr-1 h-3 w-3" />
          Sent
        </Badge>
      </div>

      {/* Meta */}
      <div className="bg-card/60 px-4 py-2.5 border-b border-border/60 flex items-center gap-3 flex-wrap text-[11px] text-muted-foreground">
        {capturedAt && (
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3" />
            Captured {format(new Date(capturedAt), "PPpp")}
          </span>
        )}
        <span className="inline-flex items-center gap-1">
          <CheckCircle2 className="h-3 w-3" />
          {entry.sentAt
            ? `Synced ${formatDistanceToNow(new Date(entry.sentAt), { addSuffix: true })}`
            : "Synced"}
        </span>
        {entry.sentAt && (
          <span className="opacity-70">{format(new Date(entry.sentAt), "PPpp")}</span>
        )}
        {entry.offline && (
          <Badge variant="outline" className="text-[9px] h-4 px-1 border-amber-400 text-amber-600">
            queued
          </Badge>
        )}
        {entry.submissionLocation && (
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3 w-3" />
            {entry.submissionLocation.lat.toFixed(5)}, {entry.submissionLocation.lng.toFixed(5)}
          </span>
        )}
      </div>

      {/* Immutable local audit trail for this submission */}
      {auditTrail.length > 0 && (
        <div className="bg-card/40 px-4 py-3 border-b border-border/60">
          <p className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            <History className="h-3.5 w-3.5" />
            History
          </p>
          <ol className="space-y-1.5">
            {auditTrail.map((log) => (
              <li key={log.id} className="flex items-center gap-2 text-[11px]">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#7C5CFF]" />
                <span className="font-medium text-foreground">
                  {AUDIT_LABEL[log.action] || log.action}
                </span>
                {log.status != null && (
                  <Badge variant="outline" className="h-4 px-1 text-[9px]">
                    HTTP {log.status}
                  </Badge>
                )}
                <span className="ml-auto text-muted-foreground tabular-nums">
                  {format(new Date(log.timestamp), "PP p")}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}


      {/* Answers (read-only) */}
      <ScrollArea className="flex-1">
        <div className="p-3 space-y-2.5 pb-24">
          {entry.formDescription && (
            <p className="text-sm text-muted-foreground px-1 pb-1">{entry.formDescription}</p>
          )}
          {rows.length === 0 ? (
            <div className="flex h-48 items-center justify-center text-sm text-muted-foreground">
              No answer fields to display.
            </div>
          ) : (
            rows.map((row, idx) => {
              const { q, value, context } = row;
              const display = formatValue(q, value);
              return (
                <div
                  key={row.key}
                  className="rounded-xl border border-border/60 bg-card p-3.5 shadow-xs"
                >
                  <div className="flex items-start gap-2">
                    <span className="mt-0.5 text-[11px] font-semibold text-muted-foreground tabular-nums">
                      {idx + 1}.
                    </span>
                    <div className="min-w-0 flex-1">
                      {context && (
                        <p className="text-[10px] font-medium uppercase tracking-wide text-[#7C5CFF] mb-0.5">
                          {context}
                        </p>
                      )}
                      <p className="text-sm font-semibold text-foreground">{q.label}</p>
                      {isMedia(q) && value ? (
                        <div className="mt-1.5">
                          <MediaAttachment value={value} questionType={q.type as string} label="attachment(s)" />
                        </div>
                      ) : (
                        <p
                          className={`mt-1.5 text-sm break-words ${
                            display === "—" ? "text-muted-foreground italic" : "text-foreground"
                          }`}
                        >
                          {display}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </ScrollArea>
    </div>
  );
};

export default SentFormViewer;
