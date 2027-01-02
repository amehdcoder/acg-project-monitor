import { useEffect, useState, useCallback } from "react";
import { Check, CheckCheck, Star } from "lucide-react";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { type ChatPerson, Face, Faces } from "./chatParts";
import type { PollPayload } from "./specialMessages";

interface Vote {
  user_id: string;
  option_index: number;
  created_at?: string | undefined;
}

interface PollMessageProps {
  messageId: string;
  poll: PollPayload;
  currentUserId?: string | undefined;
  isOwn: boolean;
  nameFor: (uid: string) => string;
  /** A person's name and picture; their name alone is used when this is not given. */
  personFor?: ((uid: string) => ChatPerson) | undefined;
  /** Poll-votes table to use. Defaults to group-chat poll votes. */
  votesTable?: string | undefined;
}

const MUTED = { color: "hsl(var(--wa-secondary-text))" } as const;
const ACCENT = "hsl(var(--wa-accent))";

/** A poll as WhatsApp shows it: the question, each option with who chose it and a bar, and "View votes". */
export function PollMessage({ messageId, poll, currentUserId, isOwn, nameFor, personFor, votesTable = "chat_poll_votes" }: PollMessageProps) {
  const [votes, setVotes] = useState<Vote[]>([]);
  const [showVoters, setShowVoters] = useState(false);
  const [busy, setBusy] = useState(false);
  const person = (uid: string): ChatPerson => personFor?.(uid) ?? { name: nameFor(uid) };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any;

  const loadVotes = useCallback(async () => {
    const { data, error } = await db.from(votesTable).select("*").eq("message_id", messageId);
    // Latest first, so the faces beside an option are the newest voters.
    if (!error) setVotes(((data as Vote[]) || []).sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? "")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messageId, votesTable]);

  useEffect(() => {
    loadVotes();
    const channel = supabase
      .channel(`poll-${votesTable}-${messageId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: votesTable, filter: `message_id=eq.${messageId}` }, () => loadVotes())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [messageId, loadVotes, votesTable]);

  const myVotes = currentUserId ? votes.filter((v) => v.user_id === currentUserId).map((v) => v.option_index) : [];
  const countFor = (idx: number) => votes.filter((v) => v.option_index === idx).length;
  const most = Math.max(1, ...poll.options.map((_, idx) => countFor(idx)));
  const top = Math.max(0, ...poll.options.map((_, idx) => countFor(idx)));

  const toggleVote = async (optionIndex: number) => {
    if (!currentUserId || busy) return;
    setBusy(true);
    const before = votes;
    const hasVoted = myVotes.includes(optionIndex);
    // Shown at once; put back if saving fails.
    setVotes((held) => {
      const others = held.filter((v) => v.user_id !== currentUserId || (poll.allowMultiple && v.option_index !== optionIndex));
      return hasVoted ? held.filter((v) => !(v.user_id === currentUserId && v.option_index === optionIndex)) : [{ user_id: currentUserId, option_index: optionIndex, created_at: new Date().toISOString() }, ...others];
    });
    try {
      if (hasVoted) {
        const { error } = await db.from(votesTable).delete().eq("message_id", messageId).eq("user_id", currentUserId).eq("option_index", optionIndex);
        if (error) throw error;
      } else {
        if (!poll.allowMultiple && myVotes.length > 0) {
          const { error } = await db.from(votesTable).delete().eq("message_id", messageId).eq("user_id", currentUserId);
          if (error) throw error;
        }
        const { error } = await db.from(votesTable).insert({ message_id: messageId, user_id: currentUserId, option_index: optionIndex });
        if (error) throw error;
      }
      await loadVotes();
    } catch {
      setVotes(before);
      toast({ title: "Your vote could not be saved", description: "Check your connection and try again.", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const ring = isOwn ? "hsl(var(--wa-bubble-out))" : "hsl(var(--wa-bubble-in))";

  return (
    <div className="w-[270px] max-w-full sm:w-[320px]">
      <h4 className="text-[15px] font-semibold leading-snug break-words">{poll.question}</h4>
      <p className="mt-0.5 flex items-center gap-1 text-xs" style={MUTED}>
        {poll.allowMultiple ? <CheckCheck className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
        {poll.allowMultiple ? "Select one or more" : "Select one"}
      </p>

      <div className="mt-2 space-y-1" role={poll.allowMultiple ? "group" : "radiogroup"} aria-label={poll.question}>
        {poll.options.map((opt, idx) => {
          const chosen = myVotes.includes(idx);
          const count = countFor(idx);
          const people = votes.filter((v) => v.option_index === idx).map((v) => person(v.user_id));
          return (
            <button
              key={idx}
              type="button"
              role={poll.allowMultiple ? "checkbox" : "radio"}
              aria-checked={chosen}
              aria-label={`${opt}, ${count} ${count === 1 ? "vote" : "votes"}`}
              onClick={() => toggleVote(idx)}
              disabled={!currentUserId}
              className="block w-full rounded-md py-1.5 text-left transition-colors hover:bg-black/5 focus-visible:outline-2 dark:hover:bg-white/10"
            >
              <span className="flex items-center gap-2">
                <span
                  className={cn("flex h-5 w-5 shrink-0 items-center justify-center border-2 transition-colors", poll.allowMultiple ? "rounded-[5px]" : "rounded-full")}
                  style={chosen ? { backgroundColor: ACCENT, borderColor: ACCENT } : { borderColor: "hsl(var(--wa-secondary-text))" }}
                >
                  {chosen ? <Check className="h-3.5 w-3.5 text-white" strokeWidth={3.5} /> : null}
                </span>
                <span className="min-w-0 flex-1 text-sm leading-snug break-words">{opt}</span>
                <Faces people={people} ring={ring} />
                <span className="min-w-[1ch] text-right text-sm tabular-nums">{count}</span>
              </span>
              <span className="ml-7 mt-1.5 block h-1.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
                <span className="block h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${(count / most) * 100}%`, backgroundColor: ACCENT }} />
              </span>
            </button>
          );
        })}
      </div>

      <button type="button" onClick={() => setShowVoters(true)} className="mt-2 w-full border-t border-black/10 pt-2 text-center text-sm font-semibold dark:border-white/15" style={{ color: ACCENT }}>
        View votes
      </button>

      <Dialog open={showVoters} onOpenChange={setShowVoters}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base break-words pr-6">{poll.question}</DialogTitle>
            <DialogDescription>
              {new Set(votes.map((v) => v.user_id)).size === 1 ? "1 person voted" : `${new Set(votes.map((v) => v.user_id)).size} people voted`}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] space-y-3 overflow-y-auto">
            {poll.options.map((opt, idx) => {
              const voters = votes.filter((v) => v.option_index === idx);
              return (
                <div key={idx} className="rounded-xl bg-muted/60 p-3">
                  <div className="flex items-start gap-2">
                    <span className="min-w-0 flex-1 text-sm font-semibold break-words">{opt}</span>
                    <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                      {voters.length} {voters.length === 1 ? "vote" : "votes"}
                      {top > 0 && voters.length === top ? <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-label="Most votes" /> : null}
                    </span>
                  </div>
                  {voters.length === 0 ? (
                    <p className="mt-1 text-xs text-muted-foreground">No votes yet</p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {voters.map((v) => (
                        <li key={v.user_id} className="flex items-center gap-2 text-sm">
                          <Face person={person(v.user_id)} size={28} />
                          <span className="min-w-0 flex-1 truncate">{nameFor(v.user_id)}</span>
                          {v.created_at ? <span className="shrink-0 text-xs text-muted-foreground">{format(new Date(v.created_at), "d MMM, HH:mm")}</span> : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
