import { useEffect, useState } from "react";
import { Check, Copy, Navigation, Radio } from "lucide-react";
import { format } from "date-fns";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { shareLive, stopLive } from "@/lib/chat/specialStore";
import { ago, MapThumb, useNow } from "./chatParts";
import { isLive, type LocationPayload } from "./specialMessages";

interface LocationMessageProps {
  location: LocationPayload;
  /** The message's id; with `isOwn` and `canChange` it lets the sender keep a live location moving and stop it. */
  messageId?: string | undefined;
  isOwn?: boolean | undefined;
  senderName?: string | undefined;
  /** True in project chats, where the sender may update their own message. */
  canChange?: boolean | undefined;
}

const MUTED = { color: "hsl(var(--wa-secondary-text))" } as const;
const ACCENT = "hsl(var(--wa-accent))";

/** A shared place as WhatsApp shows it: a map with a pin, the place's name, and a live line while it is being shared. */
export function LocationMessage({ location: given, messageId, isOwn = false, senderName, canChange = false }: LocationMessageProps) {
  // A stop made here shows at once; the chat's own update then brings the same thing.
  const [ended, setEnded] = useState<LocationPayload | null>(null);
  useEffect(() => setEnded(null), [given]);
  const location = ended ?? given;
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [stopping, setStopping] = useState(false);
  const wasLive = !!location.liveUntil;
  const now = useNow(wasLive && !location.liveEnded);
  const live = isLive(location, now);
  const { lat, lng, label, address, accuracy } = location;

  // The sender's own live location keeps moving for as long as this page is open.
  useEffect(() => {
    if (isOwn && canChange && messageId && isLive(given, Date.now())) shareLive(messageId, given);
  }, [isOwn, canChange, messageId, given]);

  const title = label || address || (wasLive ? (isOwn ? "Your live location" : `${senderName || "Member"}'s live location`) : isOwn ? "Your location" : `${senderName || "Member"}'s location`);
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${lat}%2C${lng}`;
  const delta = 0.004;
  const embedSrc = `https://www.openstreetmap.org/export/embed.html?bbox=${lng - delta}%2C${lat - delta}%2C${lng + delta}%2C${lat + delta}&layer=mapnik&marker=${lat}%2C${lng}`;

  const copyCoords = async () => {
    try {
      await navigator.clipboard.writeText(`${lat}, ${lng}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast({ title: "Couldn't copy", variant: "destructive" });
    }
  };

  const stop = async () => {
    if (!messageId || stopping) return;
    setStopping(true);
    try {
      setEnded(await stopLive(messageId, location));
    } catch {
      toast({ title: "Couldn't stop sharing", description: "Check your connection and try again.", variant: "destructive" });
    } finally {
      setStopping(false);
    }
  };

  return (
    <div className="w-[260px] max-w-full sm:w-[300px]">
      <button type="button" onClick={() => setOpen(true)} className="block w-full overflow-hidden rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-2" aria-label={`Open the map: ${title}`}>
        <MapThumb lat={lat} lng={lng} width={300} height={150} live={live} />
      </button>
      <div className="px-0.5 pt-1.5">
        {wasLive ? (
          <p className="flex items-center gap-1.5 text-[13px] font-semibold" style={live ? { color: ACCENT } : MUTED}>
            <Radio className="h-3.5 w-3.5 shrink-0" />
            {live ? `Live until ${format(new Date(location.liveUntil as string), "HH:mm")}` : "Live location ended"}
          </p>
        ) : null}
        {label || address || !wasLive ? <p className="text-sm font-semibold leading-snug break-words">{label || address || "Location"}</p> : null}
        {label && address ? (
          <p className="text-xs break-words" style={MUTED}>
            {address}
          </p>
        ) : null}
        <p className="text-xs" style={MUTED}>
          {live && location.updatedAt ? `Updated ${ago(location.updatedAt, now)}` : accuracy != null ? `Accurate to ${Math.round(accuracy)} m` : `${lat.toFixed(5)}, ${lng.toFixed(5)}`}
        </p>
      </div>
      {live && isOwn && canChange && messageId ? (
        <button type="button" onClick={stop} disabled={stopping} className="mt-1.5 w-full border-t border-black/10 pt-1.5 text-center text-sm font-semibold text-red-600 disabled:opacity-60 dark:border-white/15">
          {stopping ? "Stopping…" : "Stop sharing"}
        </button>
      ) : null}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg gap-3 rounded-2xl p-4">
          <DialogHeader>
            <DialogTitle className="text-base break-words pr-6">{title}</DialogTitle>
            <DialogDescription>
              {live ? `Sharing live until ${format(new Date(location.liveUntil as string), "HH:mm")}${location.updatedAt ? ` · updated ${ago(location.updatedAt, now)}` : ""}` : wasLive ? "Live location ended. This is where it was last shared." : address && label ? address : "Shared location"}
            </DialogDescription>
          </DialogHeader>
          <div className="overflow-hidden rounded-xl border border-border">
            <iframe key={`${lat},${lng}`} title={title} src={embedSrc} className="h-[46vh] min-h-[240px] w-full" loading="lazy" />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="tabular-nums text-muted-foreground">
              {lat.toFixed(6)}, {lng.toFixed(6)}
              {accuracy != null ? ` · accurate to ${Math.round(accuracy)} m` : ""}
            </span>
            <button type="button" onClick={copyCoords} className="inline-flex h-9 items-center gap-1 rounded-md px-2 text-primary hover:bg-muted" aria-label="Copy coordinates">
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? "Copied" : "Copy"}
            </button>
            <a href={directionsUrl} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
              <Navigation className="h-4 w-4" /> Get directions
            </a>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
