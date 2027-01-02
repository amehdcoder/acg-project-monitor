import { useCallback, useState } from "react";
import { CopyCheck, MapPin } from "lucide-react";

import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { repeatDecision, repeatPlace, type RepeatAnswer, type RepeatDecision, type RepeatMatch, type RepeatUnit } from "@/lib/microplanning/repeatEntry";

type Refusal = Exclude<RepeatDecision, { ok: true }>;
type Reply = Exclude<RepeatAnswer, null> | "back";

const when = (value: string | null): string => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "";
};

/** The question put to someone whose entry repeats one already on the dashboard: go back, correct it, or say it is another place. */
export function useRepeatPrompt() {
  const [pending, setPending] = useState<{ refusal: Refusal; resolve: (reply: Reply) => void } | null>(null);
  const ask = useCallback((refusal: Refusal) => new Promise<Reply>((resolve) => setPending({ refusal, resolve })), []);
  const reply = (value: Reply) => {
    pending?.resolve(value);
    setPending(null);
  };
  const refusal = pending?.refusal;
  const many = (refusal?.matches.length ?? 0) > 1;
  const dialog = (
    <AlertDialog open={!!pending} onOpenChange={(open) => { if (!open) reply("back"); }}>
      <AlertDialogContent className="max-w-lg">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2 text-base">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300"><CopyCheck className="h-4 w-4" /></span>
            {refusal?.blocked ? "Already recorded by its settlements" : "Already on the dashboard"}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-left text-sm">
            {refusal?.blocked
              ? "This community is already on the Geo Microplanning dashboard for this facility, year, campaign and type of MDA, recorded settlement by settlement. To correct it, turn on “Does this community have settlements under it?” and enter the settlements you are correcting."
              : `${many ? "These places are" : "This place is"} already on the Geo Microplanning dashboard for this facility, year, campaign and type of MDA, so ${many ? "they" : "it"} cannot be added again.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ul className="max-h-48 space-y-1.5 overflow-y-auto" aria-label="Entries already on the dashboard">
          {refusal?.matches.map((match: RepeatMatch) => (
            <li key={`${match.at}-${match.id}`} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2 rounded-md border bg-muted/40 px-3 py-2 text-xs">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
              <div className="min-w-0">
                <p className="font-semibold text-foreground break-words">{repeatPlace(match)}</p>
                <p className="text-muted-foreground break-words">{[match.flhf_name, when(match.created_at) && `sent ${when(match.created_at)}`, !match.exact && "similar name"].filter(Boolean).join(" · ")}</p>
              </div>
            </li>
          ))}
        </ul>
        {refusal?.canCorrect && (
          <p className="rounded-md border border-dashed border-primary/40 bg-primary/5 px-3 py-2 text-xs text-foreground">
            <strong>Correcting {many ? "them" : "it"}?</strong> Continue as a correction: what you filled in replaces the earlier entry, and anything you left blank keeps its earlier value.
          </p>
        )}
        <AlertDialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" onClick={() => reply("back")}>Go back</Button>
          {refusal?.canBeDifferent && <Button type="button" variant="secondary" onClick={() => reply("different")}>It is a different place</Button>}
          {refusal?.canCorrect && <Button type="button" onClick={() => reply("correction")}>This is a correction</Button>}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
  return { ask, dialog };
}

export interface SettledRepeats {
  /** The entry each repeated one is saved over, by its position among the entries being added. */
  targets: Map<number, string>;
  answer: RepeatAnswer;
}

/** Finds what the entries repeat and, when they repeat something, asks. Resolves null when the person goes back. */
export async function settleRepeats(units: RepeatUnit[], find: (units: RepeatUnit[]) => Promise<RepeatMatch[]>, ask: (refusal: Refusal) => Promise<Reply>): Promise<SettledRepeats | null> {
  const matches = await find(units);
  const first = repeatDecision(matches, null);
  if (first.ok) return { targets: first.targets, answer: null };
  const reply = await ask(first);
  if (reply === "back") return null;
  const decided = repeatDecision(matches, reply);
  return decided.ok ? { targets: decided.targets, answer: reply } : null;
}
