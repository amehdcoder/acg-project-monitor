// Server-only: the GRID3 facilities and settlements of one ward, read from the same per-State lists the web form
// searches (public/data/grid3). Mirrors `collectFromShard` in src/lib/grid3NigeriaData.ts: keep them in step.
type Entry = [string, number | null, number | null];
type Shard = Record<string, Record<string, Entry[]>>;

export interface WardPlace {
  name: string;
  lat: number | null;
  lng: number | null;
}

/** The most names one ward is sent: what a search list on a phone can hold comfortably. */
const MOST = 1500;

const slug = (name: string): string => {
  const plain = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return plain === "abuja" || plain === "fct_abuja" || plain === "federal_capital_territory" ? "fct" : plain;
};

const norm = (name: string): string =>
  name
    .toLowerCase()
    .trim()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(area council|municipal area council|local government area|lga|ward|central)\b/g, "")
    .replace(/\b(i|ii|iii|iv|v|vi|vii|viii|ix|x|1|2|3|4|5|6|7|8|9|10)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();

// Names the lists write differently from the national registry (the web's `lgaAliases`).
const ALSO: Record<string, string[]> = { "Abuja Municipal": ["Abuja Municipal Area Council", "Municipal Area Council"] };

/** The key a list files a place under: its own name, else the name written another way. */
export function keyFor(record: Record<string, unknown>, wanted: string): string | null {
  if (!wanted) return null;
  const names = [wanted, ...(ALSO[wanted] ?? [])];
  for (const name of names) if (name in record) return name;
  const plain = names.map(norm).filter(Boolean);
  if (!plain.length) return null;
  const keys = Object.keys(record);
  return keys.find((key) => plain.includes(norm(key))) ?? keys.find((key) => plain.some((name) => norm(key).includes(name) || (norm(key) !== "" && name.includes(norm(key))))) ?? null;
}

/** The ward's entries; when the list does not know the ward, the whole LGA's, as the web form offers. */
export function placesIn(shard: Shard, lga: string, ward: string): WardPlace[] {
  const lgaKey = keyFor(shard, lga);
  const wards = lgaKey ? shard[lgaKey] : undefined;
  if (!wards) return [];
  const wardKey = keyFor(wards, ward);
  const entries = wardKey ? (wards[wardKey] ?? []) : Object.values(wards).flat();
  const seen = new Set<string>();
  const out: WardPlace[] = [];
  for (const entry of entries) {
    const name = typeof entry[0] === "string" ? entry[0].trim() : "";
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const lat = typeof entry[1] === "number" && Math.abs(entry[1]) <= 90 ? entry[1] : null;
    const lng = typeof entry[2] === "number" && Math.abs(entry[2]) <= 180 ? entry[2] : null;
    out.push({ name: name.slice(0, 200), lat: lat !== null && lng !== null ? lat : null, lng: lat !== null && lng !== null ? lng : null });
    if (out.length >= MOST) break;
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

async function shardOf(origin: string, kind: "fac" | "set", state: string): Promise<Shard> {
  const name = slug(state);
  if (!name) return {};
  try {
    // The lists are the site's own files; nothing else is ever fetched here.
    const reply = await fetch(`${origin}/data/grid3/${kind}/${name}.json`, { redirect: "error", signal: AbortSignal.timeout(15_000) });
    if (!reply.ok) return {};
    const data: unknown = await reply.json();
    return data && typeof data === "object" && !Array.isArray(data) ? (data as Shard) : {};
  } catch {
    return {};
  }
}

/** A ward's facilities and settlements; empty lists when the lists cannot be read, and the names are then typed. */
export async function wardPlaces(origin: string, state: string, lga: string, ward: string): Promise<{ facilities: WardPlace[]; settlements: WardPlace[] }> {
  const [facilities, settlements] = await Promise.all([shardOf(origin, "fac", state), shardOf(origin, "set", state)]);
  return { facilities: placesIn(facilities, lga, ward), settlements: placesIn(settlements, lga, ward) };
}
