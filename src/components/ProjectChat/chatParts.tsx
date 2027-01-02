// Small parts the chat's location, poll and event messages share.
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { mapTiles } from "./specialMessages";

export interface ChatPerson {
  name: string;
  avatarUrl?: string | null | undefined;
}

const TONES = ["#00a884", "#1fa2ff", "#e2548b", "#f59e0b", "#7c5cff", "#ef5b3b", "#0ea5a4", "#64748b"];
const toneOf = (name: string) => {
  let sum = 0;
  for (let at = 0; at < name.length; at += 1) sum = (sum * 31 + name.charCodeAt(at)) >>> 0;
  return TONES[sum % TONES.length];
};
const initialsOf = (name: string) => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return ((words.length > 1 ? `${words[0]?.[0] ?? ""}${words[words.length - 1]?.[0] ?? ""}` : (words[0] ?? "").slice(0, 2)) || "?").toUpperCase();
};

/** A round picture of one person: their own image when it can be shown, otherwise initials on a steady colour. */
export function Face({ person, size = 20, className, ring }: { person: ChatPerson; size?: number; className?: string; ring?: string }) {
  const [broken, setBroken] = useState(false);
  const picture = person.avatarUrl && /^https?:\/\//.test(person.avatarUrl) && !broken ? person.avatarUrl : null;
  return (
    <span
      title={person.name}
      className={cn("inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-bold text-white", className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42), backgroundColor: toneOf(person.name), ...(ring ? { border: `1.5px solid ${ring}` } : {}) }}
    >
      {picture ? <img src={picture} alt="" className="h-full w-full object-cover" onError={() => setBroken(true)} /> : initialsOf(person.name)}
    </span>
  );
}

/** Up to three overlapping faces. */
export function Faces({ people, size = 18, ring = "hsl(var(--wa-bubble-in))" }: { people: ChatPerson[]; size?: number; ring?: string }) {
  if (!people.length) return null;
  return (
    <span className="flex items-center">
      {people.slice(0, 3).map((person, at) => (
        <Face key={`${person.name}-${at}`} person={person} size={size} ring={ring} className={cn(at > 0 && "-ml-1.5")} />
      ))}
    </span>
  );
}

/** A still map with the position at its centre and a pin on it; a live one has a pulsing ring. */
export function MapThumb({ lat, lng, width, height, zoom = 15, live = false, className }: { lat: number; lng: number; width: number; height: number; zoom?: number; live?: boolean; className?: string }) {
  const tiles = mapTiles(lat, lng, zoom, width, height);
  return (
    <span className={cn("relative block overflow-hidden bg-[#e8eaed]", className)} style={{ width: "100%", maxWidth: width, height }} aria-hidden="true">
      <span className="absolute left-1/2 top-0 block" style={{ width, height, transform: "translateX(-50%)" }}>
        {tiles.map((tile) => (
          <img key={tile.url} src={tile.url} alt="" draggable={false} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" className="absolute max-w-none select-none" style={{ left: tile.left, top: tile.top, width: 256, height: 256 }} />
        ))}
      </span>
      {live && <span className="absolute left-1/2 top-1/2 h-14 w-14 -translate-x-1/2 -translate-y-1/2 animate-ping rounded-full bg-[#00a884]/30 motion-reduce:animate-none" />}
      <svg viewBox="0 0 24 32" className="absolute left-1/2 top-1/2 h-9 w-7 -translate-x-1/2 -translate-y-full drop-shadow" aria-hidden="true">
        <path d="M12 0C5.4 0 0 5.3 0 11.8 0 20.7 12 32 12 32s12-11.3 12-20.2C24 5.3 18.6 0 12 0z" fill={live ? "#00a884" : "#ea4335"} />
        <circle cx="12" cy="11.8" r="4.6" fill="#fff" />
      </svg>
      <span className="absolute bottom-0 right-0 bg-white/80 px-1 text-[9px] leading-[14px] text-[#444]">© OpenStreetMap</span>
    </span>
  );
}

/** The time now, read again every so often while `on`, so "live" and "updated … ago" stay true. */
export function useNow(on: boolean, everyMs = 20_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [on, everyMs]);
  return now;
}

/** "just now", "3 min ago", "2 h ago". */
export function ago(at: string | undefined, now: number): string {
  if (!at) return "";
  const minutes = Math.floor((now - new Date(at).getTime()) / 60_000);
  if (!Number.isFinite(minutes) || minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  return `${Math.floor(minutes / 60)} h ago`;
}
