import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { FileCheck2, ListPlus, ListMinus, PenLine, Shuffle, ListChecks, Sparkles, X } from "lucide-react";
import type { KoboCache } from "./koboClient";
import { indexQuestions } from "./schemaChanges";

const ackKey = (id: string) => `amehnities.isc.schemaAck.${id}`;

function when(ts?: string | null) {
  if (!ts) return "—";
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString();
}

/**
 * Shows the form structure detected from KoboToolbox and, when the form's
 * questions change there, a clear summary of what was added, removed or edited.
 * The dashboard already uses the updated questions; this only explains it.
 */
export default function KoboSchemaUpdateBanner({ cache, scopeId }: { cache: KoboCache | null; scopeId: string }) {
  const [open, setOpen] = useState(false);
  const [ackTick, setAckTick] = useState(0);
  const change = cache?.schemaChange ?? null;
  const questionCount = useMemo(() => indexQuestions(cache?.survey).size, [cache?.survey]);

  const acknowledged = useMemo(() => {
    try { return !!change && localStorage.getItem(ackKey(scopeId)) === change.detectedAt; } catch { return false; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [change, scopeId, ackTick]);

  if (!cache?.survey?.length) return null;
  const dismiss = () => {
    try { if (change) localStorage.setItem(ackKey(scopeId), change.detectedAt); } catch { /* ignore */ }
    setAckTick((n) => n + 1);
  };

  const stats = change ? [
    { label: "New", n: change.added.length, icon: ListPlus, cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200" },
    { label: "Removed", n: change.removed.length, icon: ListMinus, cls: "bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-200" },
    { label: "Reworded", n: change.relabelled.length, icon: PenLine, cls: "bg-sky-100 text-sky-800 dark:bg-sky-900/30 dark:text-sky-200" },
    { label: "Type changed", n: change.retyped.length, icon: Shuffle, cls: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200" },
    { label: "Options changed", n: change.choicesChanged.length, icon: ListChecks, cls: "bg-violet-100 text-violet-800 dark:bg-violet-900/30 dark:text-violet-200" },
  ].filter((s) => s.n > 0) : [];

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 text-xs" data-testid="kobo-schema-status">
        <Badge variant="outline" className="gap-1 border-primary/30 bg-primary/5 text-foreground">
          <FileCheck2 className="h-3 w-3 text-primary" />
          {questionCount} questions auto-detected from KoboToolbox
        </Badge>
        <span className="text-muted-foreground">
          Form checked {when(cache.schemaCheckedAt ?? cache.fetchedAt)}
          {cache.schemaModifiedAt && <> · last edited on KoboToolbox {when(cache.schemaModifiedAt)}</>}
        </span>
        {change && acknowledged && (
          <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => setOpen(true)}>Last form update</Button>
        )}
      </div>

      {change && !acknowledged && (
        <div
          role="status"
          data-testid="kobo-schema-update"
          className="relative overflow-hidden rounded-xl border border-primary/30 bg-gradient-to-r from-primary/10 via-sky-50 to-emerald-50 p-4 dark:via-sky-950/20 dark:to-emerald-950/20"
        >
          <button aria-label="Dismiss form update notice" onClick={dismiss} className="absolute right-3 top-3 rounded p-1 text-muted-foreground hover:bg-background/60">
            <X className="h-4 w-4" />
          </button>
          <div className="flex flex-wrap items-start gap-3 pr-8">
            <div className="rounded-lg bg-primary p-2 text-primary-foreground"><Sparkles className="h-5 w-5" /></div>
            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <p className="text-sm font-semibold">The checklist form was updated on KoboToolbox</p>
                <p className="text-xs text-muted-foreground">
                  Detected {when(change.detectedAt)}. Tables, charts and exports now use the updated questions automatically; earlier submissions are kept as collected.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {stats.map((s) => (
                  <span key={s.label} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ${s.cls}`}>
                    <s.icon className="h-3 w-3" /> {s.n} {s.label}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => setOpen(true)}>Review changes</Button>
              <Button size="sm" variant="outline" onClick={dismiss}>Got it</Button>
            </div>
          </div>
        </div>
      )}

      {change && (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Form update from KoboToolbox</DialogTitle>
              <DialogDescription>
                Detected {when(change.detectedAt)} · {change.total} change{change.total === 1 ? "" : "s"} · now {questionCount} questions
              </DialogDescription>
            </DialogHeader>
            <ScrollArea className="max-h-[60vh] pr-3">
              <div className="space-y-4 text-sm">
                <Section title="New questions" tone="text-emerald-700 dark:text-emerald-300" items={change.added.map((q) => ({ key: q.path, main: q.label, sub: `${q.path} · ${q.type}` }))} />
                <Section title="Removed questions" tone="text-rose-700 dark:text-rose-300" note="Answers already collected for these stay in Records and exports." items={change.removed.map((q) => ({ key: q.path, main: q.label, sub: `${q.path} · ${q.type}` }))} />
                <Section title="Reworded questions" tone="text-sky-700 dark:text-sky-300" items={change.relabelled.map((q) => ({ key: q.path, main: q.label, sub: `Was: “${q.previousLabel}” · ${q.path}` }))} />
                <Section title="Question type changed" tone="text-amber-700 dark:text-amber-300" items={change.retyped.map((q) => ({ key: q.path, main: q.label, sub: `${q.previousType} → ${q.type} · ${q.path}` }))} />
                <Section title="Answer options changed" tone="text-violet-700 dark:text-violet-300" items={change.choicesChanged.map((q) => ({
                  key: q.path, main: q.label,
                  sub: [q.added.length && `Added: ${q.added.join(", ")}`, q.removed.length && `Removed: ${q.removed.join(", ")}`, q.relabelled.length && `Reworded: ${q.relabelled.join(", ")}`].filter(Boolean).join(" · "),
                }))} />
              </div>
            </ScrollArea>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

function Section({ title, tone, note, items }: { title: string; tone: string; note?: string | undefined; items: { key: string; main: string; sub: string }[] }) {
  if (!items.length) return null;
  return (
    <section>
      <h4 className={`mb-1 text-xs font-semibold uppercase tracking-wide ${tone}`}>{title} ({items.length})</h4>
      {note && <p className="mb-1 text-xs text-muted-foreground">{note}</p>}
      <ul className="divide-y rounded-md border">
        {items.map((i) => (
          <li key={i.key} className="px-3 py-2">
            <div className="font-medium">{i.main}</div>
            <div className="text-xs text-muted-foreground break-words">{i.sub}</div>
          </li>
        ))}
      </ul>
    </section>
  );
}
