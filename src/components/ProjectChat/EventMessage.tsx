import { useCallback, useEffect, useState } from "react";
import { format, isSameDay } from "date-fns";
import { CalendarDays, CalendarPlus, Check, ChevronRight, Clock, HelpCircle, MapPin, Pencil, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { saveSpecial } from "@/lib/chat/specialStore";
import { cn } from "@/lib/utils";
import { type ChatPerson, Face, Faces } from "./chatParts";
import { EventDialog } from "./ComposerActionsMenu";
import { eventIcs, type EventPayload } from "./specialMessages";

interface Rsvp {
  user_id: string;
  status: string;
  updated_at?: string | undefined;
}

interface EventMessageProps {
  messageId: string;
  event: EventPayload;
  currentUserId?: string | undefined;
  isOwn?: boolean | undefined;
  nameFor: (uid: string) => string;
  personFor?: ((uid: string) => ChatPerson) | undefined;
  /** Event-RSVP table to use. Defaults to group-chat RSVPs. */
  rsvpsTable?: string | undefined;
  /** True in project chats, where the person who made the event may change it or call it off. */
  canChange?: boolean | undefined;
}

const RSVP_OPTIONS: { value: string; label: string; icon: typeof Check }[] = [
  { value: "going", label: "Going", icon: Check },
  { value: "maybe", label: "Maybe", icon: HelpCircle },
  { value: "no", label: "Can't go", icon: X },
];

const MUTED = { color: "hsl(var(--wa-secondary-text))" } as const;
const ACCENT = "hsl(var(--wa-accent))";

/** "Sat 4 Jan 2027, 14:00 – 16:00", or both days when the event ends on another one. */
export function eventTime(event: Pick<EventPayload, "startsAt" | "endsAt">): string {
  const start = new Date(event.startsAt);
  if (Number.isNaN(start.getTime())) return "";
  const from = format(start, "EEE d MMM yyyy, HH:mm");
  if (!event.endsAt) return from;
  const end = new Date(event.endsAt);
  if (Number.isNaN(end.getTime())) return from;
  return isSameDay(start, end) ? `${from} – ${format(end, "HH:mm")}` : `${from} – ${format(end, "EEE d MMM, HH:mm")}`;
}

/** An event as WhatsApp shows it: what, when and where, who is going, a reply, and the details behind a tap. */
export function EventMessage({ messageId, event: given, currentUserId, isOwn = false, nameFor, personFor, rsvpsTable = "chat_event_rsvps", canChange = false }: EventMessageProps) {
  const [rsvps, setRsvps] = useState<Rsvp[]>([]);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // A change made here shows at once; the chat's own update then brings the same thing.
  const [changed, setChanged] = useState<EventPayload | null>(null);
  useEffect(() => setChanged(null), [given]);
  const event = changed ?? given;
  const person = (uid: string): ChatPerson => personFor?.(uid) ?? { name: nameFor(uid) };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any;

  const load = useCallback(async () => {
    const { data, error } = await db.from(rsvpsTable).select("*").eq("message_id", messageId);
    if (!error) setRsvps(((data as Rsvp[]) || []).sort((a, b) => (b.updated_at ?? "").localeCompare(a.updated_at ?? "")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messageId, rsvpsTable]);

  useEffect(() => {
    load();
    const channel = supabase
      .channel(`event-${rsvpsTable}-${messageId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: rsvpsTable, filter: `message_id=eq.${messageId}` }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [messageId, load, rsvpsTable]);

  const myStatus = currentUserId ? rsvps.find((r) => r.user_id === currentUserId)?.status : undefined;
  const cancelled = event.cancelled === true;
  const past = new Date(event.endsAt ?? event.startsAt).getTime() < Date.now();

  const setRsvp = async (status: string) => {
    if (!currentUserId || busy || cancelled) return;
    setBusy(true);
    const before = rsvps;
    const off = myStatus === status;
    setRsvps((held) => [...(off ? [] : [{ user_id: currentUserId, status, updated_at: new Date().toISOString() }]), ...held.filter((r) => r.user_id !== currentUserId)]);
    try {
      const { error } = off
        ? await db.from(rsvpsTable).delete().eq("message_id", messageId).eq("user_id", currentUserId)
        : await db.from(rsvpsTable).upsert({ message_id: messageId, user_id: currentUserId, status }, { onConflict: "message_id,user_id" });
      if (error) throw error;
      await load();
    } catch {
      setRsvps(before);
      toast({ title: "Your reply could not be saved", description: "Check your connection and try again.", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const change = async (next: EventPayload, done: string) => {
    const before = changed;
    setChanged(next);
    try {
      await saveSpecial(messageId, next);
      toast({ title: done });
    } catch {
      setChanged(before);
      toast({ title: "The event could not be changed", description: "Check your connection and try again.", variant: "destructive" });
    }
  };

  const addToCalendar = () => {
    const url = URL.createObjectURL(new Blob([eventIcs(event, messageId)], { type: "text/calendar;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${event.name.replace(/[^\w\- ]+/g, "").trim().slice(0, 60) || "event"}.ics`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const going = rsvps.filter((r) => r.status === "going");
  const start = new Date(event.startsAt);
  const ring = isOwn ? "hsl(var(--wa-bubble-out))" : "hsl(var(--wa-bubble-in))";
  const lists = RSVP_OPTIONS.map((opt) => ({ ...opt, people: rsvps.filter((r) => r.status === opt.value) }));

  return (
    <div className="w-[260px] max-w-full sm:w-[300px]">
      <button type="button" onClick={() => setOpen(true)} className="flex w-full items-start gap-2.5 rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-2" aria-label={`Event details: ${event.name}`}>
        <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center overflow-hidden rounded-xl bg-black/5 dark:bg-white/10">
          {Number.isNaN(start.getTime()) ? (
            <CalendarDays className="h-6 w-6" style={{ color: ACCENT }} />
          ) : (
            <>
              <span className="text-[10px] font-bold uppercase leading-none" style={{ color: cancelled ? "hsl(var(--wa-secondary-text))" : ACCENT }}>
                {format(start, "MMM")}
              </span>
              <span className="text-lg font-bold leading-tight">{format(start, "d")}</span>
            </>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn("block text-[15px] font-semibold leading-snug break-words", cancelled && "line-through opacity-70")}>{event.name}</span>
          {cancelled ? <span className="mt-0.5 inline-block rounded bg-red-600/10 px-1.5 py-0.5 text-[11px] font-bold text-red-600">Cancelled</span> : null}
          <span className="mt-0.5 flex items-start gap-1.5 text-xs" style={MUTED}>
            <Clock className="mt-[1px] h-3.5 w-3.5 shrink-0" />
            <span>{eventTime(event)}</span>
          </span>
          {event.location ? (
            <span className="mt-0.5 flex items-start gap-1.5 text-xs" style={MUTED}>
              <MapPin className="mt-[1px] h-3.5 w-3.5 shrink-0" />
              <span className="break-words">{event.location}</span>
            </span>
          ) : null}
        </span>
        <ChevronRight className="mt-1 h-4 w-4 shrink-0" style={MUTED} />
      </button>

      {event.description ? <p className="mt-2 line-clamp-3 text-sm leading-snug break-words whitespace-pre-wrap">{event.description}</p> : null}

      <div className="mt-2 flex min-h-[22px] items-center gap-1.5 text-xs" style={MUTED}>
        <Faces people={going.map((r) => person(r.user_id))} ring={ring} />
        <span>{going.length === 0 ? "No one has replied yet" : `${going.length} going`}</span>
      </div>

      {!cancelled ? (
        <div className="mt-2 grid grid-cols-3 gap-1.5 border-t border-black/10 pt-2 dark:border-white/15" role="group" aria-label="Your reply">
          {RSVP_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = myStatus === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                disabled={!currentUserId}
                onClick={() => setRsvp(opt.value)}
                className={cn("flex min-h-[36px] items-center justify-center gap-1 rounded-full text-xs font-semibold transition-colors", active ? "text-white" : "bg-black/5 hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/15")}
                style={active ? { backgroundColor: ACCENT } : { color: ACCENT }}
              >
                <Icon className="h-3.5 w-3.5" />
                {opt.label}
              </button>
            );
          })}
        </div>
      ) : null}

      <Dialog open={open} onOpenChange={(next) => (setOpen(next), setConfirming(false))}>
        <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle className={cn("text-lg break-words pr-6", cancelled && "line-through")}>{event.name}</DialogTitle>
            <DialogDescription>{cancelled ? "This event was cancelled." : past ? "This event has passed." : `Made by ${isOwn ? "you" : "a member of this chat"}`}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 text-sm">
            <p className="flex items-start gap-2">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" /> <span>{eventTime(event)}</span>
            </p>
            {event.location ? (
              <p className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.location)}`} target="_blank" rel="noopener noreferrer" className="break-words text-primary underline-offset-2 hover:underline">
                  {event.location}
                </a>
              </p>
            ) : null}
            {event.description ? <p className="whitespace-pre-wrap break-words text-muted-foreground">{event.description}</p> : null}
          </div>

          <div className="flex flex-wrap gap-2">
            {!cancelled ? (
              <Button variant="outline" size="sm" onClick={addToCalendar}>
                <CalendarPlus className="mr-1 h-4 w-4" /> Add to calendar
              </Button>
            ) : null}
            {isOwn && canChange && !cancelled ? (
              <>
                <Button variant="outline" size="sm" onClick={() => (setOpen(false), setEditing(true))}>
                  <Pencil className="mr-1 h-4 w-4" /> Edit event
                </Button>
                {confirming ? (
                  <>
                    <Button variant="destructive" size="sm" onClick={() => (setConfirming(false), void change({ ...event, cancelled: true }, "Event cancelled"))}>
                      Yes, cancel it
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
                      Keep it
                    </Button>
                  </>
                ) : (
                  <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => setConfirming(true)}>
                    Cancel event
                  </Button>
                )}
              </>
            ) : null}
          </div>

          <div className="space-y-3">
            {lists.map((list) => (
              <div key={list.value}>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {list.label} · {list.people.length}
                </p>
                {list.people.length === 0 ? (
                  <p className="mt-1 text-sm text-muted-foreground">No one yet</p>
                ) : (
                  <ul className="mt-1.5 space-y-2">
                    {list.people.map((r) => (
                      <li key={r.user_id} className="flex items-center gap-2 text-sm">
                        <Face person={person(r.user_id)} size={28} />
                        <span className="min-w-0 flex-1 truncate">{nameFor(r.user_id)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {editing ? (
        <EventDialog
          open
          onOpenChange={(next) => (next ? undefined : setEditing(false))}
          initial={event}
          title="Edit event"
          submitLabel="Save changes"
          onSubmit={(next) => void change({ ...event, ...next, ...(event.cancelled ? { cancelled: true } : {}) }, "Event updated")}
        />
      ) : null}
    </div>
  );
}
