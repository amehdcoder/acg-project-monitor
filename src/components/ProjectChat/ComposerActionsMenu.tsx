import { useEffect, useRef, useState } from "react";
import { Plus, BarChart3, MapPin, CalendarPlus, X, Loader2, Check, Radio, RefreshCw } from "lucide-react";
import { format } from "date-fns";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { MapThumb } from "./chatParts";
import { LIVE_CHOICES, pollOptions, pollRows, type PollPayload, type LocationPayload, type EventPayload } from "./specialMessages";

interface ComposerActionsMenuProps {
  onSendPoll: (payload: PollPayload) => void;
  onSendLocation: (payload: LocationPayload) => void;
  onSendEvent: (payload: EventPayload) => void;
  disabled?: boolean | undefined;
  /** True where a live location can be kept moving: project chats. */
  allowLive?: boolean | undefined;
}

export function ComposerActionsMenu({
  onSendPoll,
  onSendLocation,
  onSendEvent,
  disabled,
  allowLive = false,
}: ComposerActionsMenuProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [pollOpen, setPollOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [eventOpen, setEventOpen] = useState(false);

  const open = (which: "poll" | "location" | "event") => {
    setMenuOpen(false);
    if (which === "poll") setPollOpen(true);
    if (which === "location") setLocationOpen(true);
    if (which === "event") setEventOpen(true);
  };

  const items = [
    {
      key: "location" as const,
      label: "Location",
      icon: MapPin,
      color: "text-emerald-500 bg-emerald-500/10",
    },
    {
      key: "poll" as const,
      label: "Poll",
      icon: BarChart3,
      color: "text-amber-500 bg-amber-500/10",
    },
    {
      key: "event" as const,
      label: "Event",
      icon: CalendarPlus,
      color: "text-rose-500 bg-rose-500/10",
    },
  ];

  return (
    <>
      <Popover open={menuOpen} onOpenChange={setMenuOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="h-10 w-10 flex-shrink-0 text-muted-foreground hover:text-foreground"
            disabled={disabled}
            aria-label="Add a location, poll or event"
          >
            <Plus className="h-5 w-5" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          side="top"
          align="start"
          className="w-auto rounded-2xl p-3"
        >
          <div className="grid grid-cols-3 gap-3">
            {items.map((it) => {
              const Icon = it.icon;
              return (
                <button
                  key={it.key}
                  type="button"
                  onClick={() => open(it.key)}
                  className="flex flex-col items-center gap-1.5 w-16"
                >
                  <span
                    className={`flex h-12 w-12 items-center justify-center rounded-full ${it.color}`}
                  >
                    <Icon className="h-6 w-6" />
                  </span>
                  <span className="text-xs text-foreground">{it.label}</span>
                </button>
              );
            })}
          </div>
        </PopoverContent>
      </Popover>

      <PollDialog
        open={pollOpen}
        onOpenChange={setPollOpen}
        onSubmit={onSendPoll}
      />
      <LocationDialog
        open={locationOpen}
        onOpenChange={setLocationOpen}
        onSubmit={onSendLocation}
        allowLive={allowLive}
      />
      <EventDialog
        open={eventOpen}
        onOpenChange={setEventOpen}
        onSubmit={onSendEvent}
      />
    </>
  );
}

/* ───────────────────────── Poll ───────────────────────── */
function PollDialog({ open, onOpenChange, onSubmit }: { open: boolean; onOpenChange: (o: boolean) => void; onSubmit: (p: PollPayload) => void }) {
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState<string[]>(["", ""]);
  const [allowMultiple, setAllowMultiple] = useState(true);

  const reset = () => {
    setQuestion("");
    setOptions(["", ""]);
    setAllowMultiple(true);
  };

  // A new empty row appears as soon as the last one is written in, as on WhatsApp.
  const setOption = (i: number, v: string) => setOptions((prev) => pollRows(prev.map((o, idx) => (idx === i ? v : o))));
  const removeOption = (i: number) => setOptions((prev) => pollRows(prev.filter((_, idx) => idx !== i)));

  const { clean, repeated } = pollOptions(options);
  const ready = question.trim().length > 0 && clean.length >= 2 && !repeated;

  const submit = () => {
    if (!ready) return;
    onSubmit({ kind: "poll", question: question.trim(), options: clean, allowMultiple });
    reset();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) reset(); }}>
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle>Create poll</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="poll-question">Question</Label>
            <Input id="poll-question" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask a question" maxLength={300} autoFocus />
          </div>
          <div className="space-y-2">
            <Label>Options</Label>
            {options.map((opt, i) => (
              <div key={i} className="flex items-center gap-2">
                <Input value={opt} onChange={(e) => setOption(i, e.target.value)} placeholder="Add option" maxLength={120} aria-label={`Option ${i + 1}`} />
                {opt.trim() && options.length > 2 ? (
                  <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" onClick={() => removeOption(i)} aria-label={`Remove option ${i + 1}`}>
                    <X className="h-4 w-4" />
                  </Button>
                ) : null}
              </div>
            ))}
            {repeated ? (
              <p className="text-xs text-destructive" role="alert">
                “{repeated}” is written twice. Each option must be different.
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">{clean.length >= 12 ? "A poll can have up to 12 options." : "Add at least two options."}</p>
            )}
          </div>
          <div className="flex items-center justify-between">
            <Label htmlFor="poll-multi">Allow multiple answers</Label>
            <Switch id="poll-multi" checked={allowMultiple} onCheckedChange={setAllowMultiple} />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={submit} disabled={!ready} className="w-full sm:w-auto">
            <Check className="h-4 w-4 mr-1" /> Send poll
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ───────────────────────── Location ───────────────────────── */
function LocationDialog({ open, onOpenChange, onSubmit, allowLive }: { open: boolean; onOpenChange: (o: boolean) => void; onSubmit: (p: LocationPayload) => void; allowLive: boolean }) {
  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [label, setLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [liveOpen, setLiveOpen] = useState(false);
  const [minutes, setMinutes] = useState<number>(60);
  const watch = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopWatch = () => {
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
    watch.current = null;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setLocating(false);
  };

  // The position keeps sharpening while the dialog is open, so what is sent is the best fix so far.
  const locate = () => {
    stopWatch();
    setError(null);
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setError("This device cannot share its location.");
      return;
    }
    setLocating(true);
    let best = Number.POSITIVE_INFINITY;
    watch.current = navigator.geolocation.watchPosition(
      (pos) => {
        const accuracy = pos.coords.accuracy ?? 9999;
        if (accuracy <= best) {
          best = accuracy;
          setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy });
        }
        if (accuracy <= 20) stopWatch();
      },
      (err) => {
        if (Number.isFinite(best)) return;
        stopWatch();
        setError(
          err.code === err.PERMISSION_DENIED
            ? "Location access is off for this site. Allow it in your browser's settings, then try again."
            : "Your position could not be found. Move near a window or outdoors and try again.",
        );
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
    timer.current = setTimeout(() => {
      const found = Number.isFinite(best);
      stopWatch();
      if (!found) setError("Your position could not be found. Move near a window or outdoors and try again.");
    }, 20000);
  };

  useEffect(() => {
    if (open) locate();
    return stopWatch;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const reset = () => {
    stopWatch();
    setCoords(null);
    setLabel("");
    setError(null);
    setLiveOpen(false);
    setMinutes(60);
  };

  const send = (live: boolean) => {
    if (!coords) return;
    const now = Date.now();
    onSubmit({
      kind: "location",
      lat: coords.lat,
      lng: coords.lng,
      accuracy: Math.round(coords.accuracy),
      label: label.trim() || undefined,
      ...(live ? { liveUntil: new Date(now + minutes * 60_000).toISOString(), updatedAt: new Date(now).toISOString() } : {}),
    });
    reset();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) reset(); }}>
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle>Send location</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="relative flex h-44 items-center justify-center overflow-hidden rounded-xl border border-border bg-muted">
            {coords ? (
              <MapThumb lat={coords.lat} lng={coords.lng} width={460} height={176} zoom={16} />
            ) : error ? (
              <p className="px-6 text-center text-sm text-destructive" role="alert">{error}</p>
            ) : (
              <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Finding where you are…</p>
            )}
            {coords || error ? (
              <Button variant="secondary" size="icon" className="absolute right-2 top-2 h-9 w-9 rounded-full shadow" onClick={locate} aria-label="Find my position again">
                <RefreshCw className={locating ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
              </Button>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="location-label">Name this place (optional)</Label>
            <Input id="location-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Clinic entrance" maxLength={120} />
          </div>

          <div className="overflow-hidden rounded-xl border border-border">
            {allowLive ? (
              <>
                <button type="button" disabled={!coords} onClick={() => setLiveOpen((was) => !was)} aria-expanded={liveOpen} className="flex w-full items-center gap-3 px-3 py-3 text-left hover:bg-muted disabled:opacity-50">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white"><Radio className="h-5 w-5" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">Share live location</span>
                    <span className="block text-xs text-muted-foreground">Updates as you move, while this page stays open</span>
                  </span>
                </button>
                {liveOpen ? (
                  <div className="space-y-3 border-t border-border bg-muted/40 px-3 py-3">
                    <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="How long to share">
                      {LIVE_CHOICES.map((choice) => (
                        <button
                          key={choice.minutes}
                          type="button"
                          role="radio"
                          aria-checked={minutes === choice.minutes}
                          onClick={() => setMinutes(choice.minutes)}
                          className={`min-h-[40px] rounded-full border text-sm font-semibold ${minutes === choice.minutes ? "border-transparent bg-emerald-600 text-white" : "border-border bg-background hover:bg-muted"}`}
                        >
                          {choice.label}
                        </button>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground">Everyone in this chat sees where you are until {format(new Date(Date.now() + minutes * 60_000), "HH:mm")}. You can stop sharing at any time.</p>
                    <Button onClick={() => send(true)} disabled={!coords} className="w-full bg-emerald-600 text-white hover:bg-emerald-700">
                      <Radio className="mr-1 h-4 w-4" /> Share for {LIVE_CHOICES.find((choice) => choice.minutes === minutes)?.label}
                    </Button>
                  </div>
                ) : null}
              </>
            ) : null}
            <button type="button" disabled={!coords} onClick={() => send(false)} className={`flex w-full items-center gap-3 px-3 py-3 text-left hover:bg-muted disabled:opacity-50 ${allowLive ? "border-t border-border" : ""}`}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-500 text-white"><MapPin className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">Send your current location</span>
                <span className="block text-xs text-muted-foreground">
                  {coords ? `Accurate to ${Math.round(coords.accuracy)} m${locating ? " · still sharpening…" : ""}` : "Waiting for your position"}
                </span>
              </span>
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ───────────────────────── Event ───────────────────────── */
const dayOf = (at: Date) => format(at, "yyyy-MM-dd");
const timeOf = (at: Date) => format(at, "HH:mm");

export function EventDialog({
  open,
  onOpenChange,
  onSubmit,
  initial,
  title = "Create event",
  submitLabel = "Send event",
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onSubmit: (p: EventPayload) => void;
  /** An event being changed; its values fill the form. */
  initial?: EventPayload | undefined;
  title?: string | undefined;
  submitLabel?: string | undefined;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [hasEnd, setHasEnd] = useState(false);
  const [endDate, setEndDate] = useState("");
  const [endTime, setEndTime] = useState("");
  const [location, setLocation] = useState("");

  // Opens on the next full hour, or on the event being changed.
  useEffect(() => {
    if (!open) return;
    const start = initial ? new Date(initial.startsAt) : new Date(Math.ceil((Date.now() + 60_000) / 3_600_000) * 3_600_000);
    const end = initial?.endsAt ? new Date(initial.endsAt) : new Date(start.getTime() + 3_600_000);
    setName(initial?.name ?? "");
    setDescription(initial?.description ?? "");
    setLocation(initial?.location ?? "");
    setDate(dayOf(start));
    setTime(timeOf(start));
    setHasEnd(!!initial?.endsAt);
    setEndDate(dayOf(end));
    setEndTime(timeOf(end));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const startsAt = date && time ? new Date(`${date}T${time}`) : null;
  const endsAt = hasEnd && endDate && endTime ? new Date(`${endDate}T${endTime}`) : null;
  const validStart = !!startsAt && !Number.isNaN(startsAt.getTime());
  const endProblem = hasEnd && validStart && (!endsAt || Number.isNaN(endsAt.getTime()) || endsAt.getTime() <= (startsAt as Date).getTime());
  const ready = name.trim().length > 0 && validStart && !endProblem;

  const submit = () => {
    if (!ready || !startsAt) return;
    onSubmit({
      kind: "event",
      name: name.trim(),
      description: description.trim() || undefined,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt ? endsAt.toISOString() : null,
      location: location.trim() || undefined,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="event-name">Event name</Label>
            <Input id="event-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Event name" maxLength={160} autoFocus />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="event-about">Description (optional)</Label>
            <Textarea id="event-about" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is it about?" rows={2} maxLength={1000} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="event-date">Start date</Label>
              <Input id="event-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="event-time">Start time</Label>
              <Input id="event-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
          </div>
          <div className="flex items-center justify-between">
            <Label htmlFor="event-has-end">Add end date and time</Label>
            <Switch id="event-has-end" checked={hasEnd} onCheckedChange={setHasEnd} />
          </div>
          {hasEnd ? (
            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="event-end-date">End date</Label>
                  <Input id="event-end-date" type="date" value={endDate} min={date} onChange={(e) => setEndDate(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="event-end-time">End time</Label>
                  <Input id="event-end-time" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
                </div>
              </div>
              {endProblem ? (
                <p className="text-xs text-destructive" role="alert">The event must end after it starts.</p>
              ) : null}
            </div>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="event-place">Location (optional)</Label>
            <Input id="event-place" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Where is it?" maxLength={200} />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={submit} disabled={!ready} className="w-full sm:w-auto">
            <Check className="h-4 w-4 mr-1" /> {submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
