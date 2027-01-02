// A Geospatial Microplanning entry that repeats one already on the dashboard: the same project, Year of
// Microplanning, Campaign Type, Type of MDA, State and LGA, and the same FLHF, Community and Settlement
// (small spelling differences allowed). Such an entry is declined unless it is a correction; a correction
// replaces what it filled and keeps what it left blank. The database decides the match
// (`microplan_existing_entries`) and applies the correction (`microplan_apply_correction`); the name rules
// here mirror the database's for a web form filled without a connection.

export type RepeatAnswer = "correction" | "different" | null;
export type RepeatKind = "whole" | "rollup" | "settlement";

export interface RepeatUnit {
  id?: string;
  year: number | null;
  campaign_type: string;
  mda_type: string | null;
  state: string;
  lga: string;
  flhf_name: string;
  community_name: string;
  settlement_name: string;
  kind: RepeatKind;
}

export interface RepeatMatch {
  /** Which of the entries being added it repeats. */
  at: number;
  id: string;
  /** The community is recorded by its settlements, so only they can be corrected. */
  blocked: boolean;
  /** The names are the same once tidied; false when they only look alike. */
  exact: boolean;
  flhf_name: string | null;
  community_name: string | null;
  settlement_name: string | null;
  created_at: string | null;
}

/** The choices of the phone form's question, and of an entry a joined device sends. */
export const REPEAT_QUESTION = "repeat_entry";
export const REPEAT_LABEL = "Is this place already on the dashboard?";
export const REPEAT_CHOICES: [RepeatAnswer & string, string][] = [
  ["correction", "Yes — I am correcting it"],
  ["different", "No — a different place with a similar name"],
];

export const repeatAnswer = (value: unknown): RepeatAnswer => (value === "correction" || value === "different" ? value : null);

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/** How an entry about to be saved is compared: as a community, a community recorded by its settlements, or a settlement. */
export function repeatUnit(row: Record<string, unknown>, id?: string): RepeatUnit {
  const meta = row["extra_metadata"];
  const mark = (row["ame_microplan"] ?? (meta && typeof meta === "object" ? (meta as Record<string, unknown>)["ame_microplan"] : null)) as Record<string, unknown> | null | undefined;
  const settlement = text(row["settlement_name"]);
  const kind: RepeatKind = mark?.["measure_scope"] === "settlement_rollup" ? "rollup" : mark?.["kind"] === "settlement" || settlement ? "settlement" : "whole";
  const year = Number(row["year_of_microplanning"]);
  return {
    ...(id ? { id } : {}),
    year: Number.isInteger(year) ? year : null,
    campaign_type: text(row["campaign_type"]),
    mda_type: text(row["mda_type"]) || null,
    state: text(row["state"]),
    lga: text(row["lga"]),
    flhf_name: text(row["flhf_name"]),
    community_name: text(row["community_name"]),
    settlement_name: kind === "settlement" ? settlement : "",
    kind,
  };
}

/** The database's answer, read defensively: it arrives as plain JSON on every path. */
export function readRepeatMatches(data: unknown): RepeatMatch[] {
  if (!Array.isArray(data)) return [];
  const out: RepeatMatch[] = [];
  for (const item of data) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    if (typeof row["id"] !== "string" || typeof row["at"] !== "number") continue;
    const name = (key: string) => (typeof row[key] === "string" && row[key] ? (row[key] as string) : null);
    out.push({ at: row["at"], id: row["id"], blocked: row["blocked"] === true, exact: row["exact"] === true, flhf_name: name("flhf_name"), community_name: name("community_name"), settlement_name: name("settlement_name"), created_at: name("created_at") });
  }
  return out;
}

export type RepeatDecision =
  | { ok: true; targets: Map<number, string> }
  | { ok: false; blocked: boolean; matches: RepeatMatch[]; canCorrect: boolean; canBeDifferent: boolean };

/**
 * Whether the entries may be saved. With no answer a repeat is declined. "correction" saves each repeat over the
 * entry it repeats. "different" lets through only names that merely look alike: the same name is the same place.
 */
export function repeatDecision(matches: RepeatMatch[], answer: RepeatAnswer): RepeatDecision {
  const relevant = answer === "different" ? matches.filter((match) => match.exact) : matches;
  if (!relevant.length) return { ok: true, targets: new Map() };
  const blocked = relevant.some((match) => match.blocked);
  if (answer === "correction" && !blocked) return { ok: true, targets: new Map(relevant.map((match) => [match.at, match.id])) };
  return { ok: false, blocked, matches: relevant, canCorrect: !blocked, canBeDifferent: matches.every((match) => !match.exact) };
}

export const repeatPlace = (match: Pick<RepeatMatch, "community_name" | "settlement_name">): string => [match.community_name, match.settlement_name].filter(Boolean).join(" / ") || "this community";

const SCOPE = "for this facility, year, campaign and type of MDA";

/** What a phone is told when its entry is declined, with the way to correct it. */
export function repeatRefusal(decision: Exclude<RepeatDecision, { ok: true }>): string {
  const places = [...new Set(decision.matches.map(repeatPlace))];
  if (decision.blocked) {
    const place = repeatPlace(decision.matches.find((match) => match.blocked) ?? decision.matches[0] ?? { community_name: null, settlement_name: null });
    return `${place} is already on the dashboard ${SCOPE}, recorded settlement by settlement. To correct it, turn on "Does this community have settlements under it?" and send the settlements you are correcting.`;
  }
  const shown = places.slice(0, 6).join("; ") + (places.length > 6 ? ` and ${places.length - 6} more` : "");
  return `Already on the dashboard ${SCOPE}: ${shown}. If you are correcting ${places.length === 1 ? "it" : "them"}, open this form, answer "${REPEAT_LABEL}" on the last step with "${REPEAT_CHOICES[0]?.[1]}", and send it again.${decision.canBeDifferent ? ` If it is a different place, choose "${REPEAT_CHOICES[1]?.[1]}".` : ""}`;
}

/** The refusal as a joined device's intake words it, and back. */
export function repeatReason(decision: Exclude<RepeatDecision, { ok: true }>): string {
  const places = [...new Set(decision.matches.map(repeatPlace))].slice(0, 6).join("; ").replace(/\|/g, "/");
  return decision.blocked ? `recorded_by_settlements|${places}` : `already_on_dashboard|${decision.canBeDifferent ? "similar" : "same"}|${places}`;
}

export function repeatReasonText(reason: string): string | null {
  const [code, ...rest] = reason.split("|");
  if (code === "recorded_by_settlements") return repeatRefusal({ ok: false, blocked: true, canCorrect: false, canBeDifferent: false, matches: [{ at: 0, id: "", blocked: true, exact: true, flhf_name: null, community_name: rest.join("|") || null, settlement_name: null, created_at: null }] });
  if (code !== "already_on_dashboard") return null;
  const places = (rest[1] ?? "").split("; ").filter(Boolean);
  return repeatRefusal({ ok: false, blocked: false, canCorrect: true, canBeDifferent: rest[0] === "similar", matches: (places.length ? places : [""]).map((place, at) => ({ at, id: "", blocked: false, exact: rest[0] !== "similar", flhf_name: null, community_name: place || null, settlement_name: null, created_at: null })) });
}

// ── The name rules, as the database applies them ─────────────────────────────────────────────

export function nameKey(name: unknown, facility = false): string {
  let key = ` ${String(name ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;
  if (facility) {
    key = key
      .replace(/ (primary health ?care (centre|center|clinic)|primary health (centre|center|clinic)|p h c) /g, " phc ")
      .replace(/ (health post|h p) /g, " hp ")
      .replace(/ centre /g, " center ");
  }
  return key.replace(/\s+/g, " ").trim();
}

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, at) => at);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min((row[j] ?? 0) + 1, (next[j - 1] ?? 0) + 1, (row[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length] ?? 0;
}

const labels = (key: string): string => key.split(" ").filter((token) => token.length === 1 || /^[ivx]+$/.test(token)).sort().join(" ");

/** The same place under two spellings. Numbers, single letters and roman numerals must agree exactly. */
export function namesMatch(a: unknown, b: unknown, facility = false): boolean {
  const ka = nameKey(a, facility);
  const kb = nameKey(b, facility);
  if (!ka || !kb) return false;
  if (ka === kb || ka.replace(/ /g, "") === kb.replace(/ /g, "")) return true;
  if (ka.split(" ").sort().join(" ") === kb.split(" ").sort().join(" ")) return true;
  if (Math.min(ka.length, kb.length) < 5) return false;
  if (ka.replace(/[^0-9]/g, "") !== kb.replace(/[^0-9]/g, "")) return false;
  if (labels(ka) !== labels(kb)) return false;
  const longest = Math.max(ka.length, kb.length);
  return distance(ka.slice(0, 200), kb.slice(0, 200)) <= (longest <= 8 ? 1 : longest <= 14 ? 2 : 3);
}

const campaignKey = (value: unknown): string => {
  const key = String(value ?? "").trim().toLowerCase();
  return ["", "ntd", "ntd_mda", "ntd (mda)"].includes(key) ? "ntd" : key;
};

type Saved = Record<string, unknown> & { id: string };

/** The same check against the entries this device already holds, for a form filled without a connection. */
export function localRepeatMatches(units: RepeatUnit[], entries: Saved[]): RepeatMatch[] {
  const out: RepeatMatch[] = [];
  units.forEach((unit, at) => {
    if (unit.year === null) return;
    const candidates = entries
      .filter((entry) => entry.id !== unit.id && Number(entry["year_of_microplanning"]) === unit.year && text(entry["state"]).toLowerCase() === unit.state.toLowerCase() && text(entry["lga"]).toLowerCase() === unit.lga.toLowerCase())
      .filter((entry) => campaignKey(entry["campaign_type"]) === campaignKey(unit.campaign_type) && (!entry["mda_type"] || !unit.mda_type || entry["mda_type"] === unit.mda_type))
      .filter((entry) => namesMatch(entry["flhf_name"], unit.flhf_name, true) && namesMatch(entry["community_name"], unit.community_name))
      .map((entry) => {
        const unitOf = repeatUnit(entry);
        return { entry, blank: !text(entry["settlement_name"]), rollup: unitOf.kind === "rollup", exactPlace: nameKey(entry["flhf_name"], true) === nameKey(unit.flhf_name, true) && nameKey(entry["community_name"]) === nameKey(unit.community_name) };
      })
      .sort((a, b) => String(b.entry["created_at"] ?? "").localeCompare(String(a.entry["created_at"] ?? "")));
    const found = (hit: (typeof candidates)[number] | undefined, blocked: boolean, exact: boolean) => {
      if (!hit) return;
      const name = (key: string) => text(hit.entry[key]) || null;
      out.push({ at, id: hit.entry.id, blocked, exact, flhf_name: name("flhf_name"), community_name: name("community_name"), settlement_name: name("settlement_name"), created_at: name("created_at") });
    };
    const exactFirst = <T extends { exactPlace: boolean }>(list: T[]): T | undefined => list.find((item) => item.exactPlace) ?? list[0];
    if (unit.kind === "settlement") {
      const named = candidates.filter((item) => !item.blank && namesMatch(item.entry["settlement_name"], unit.settlement_name));
      const same = named.find((item) => item.exactPlace && nameKey(item.entry["settlement_name"]) === nameKey(unit.settlement_name));
      found(same ?? named[0], false, !!same);
    } else if (unit.kind === "rollup") {
      const hit = exactFirst(candidates.filter((item) => item.blank));
      found(hit, false, !!hit?.exactPlace);
    } else {
      const own = exactFirst(candidates.filter((item) => item.blank && !item.rollup));
      const rollup = exactFirst(candidates.filter((item) => item.rollup));
      const named = candidates.filter((item) => !item.blank);
      const hit = own ?? rollup ?? exactFirst(named);
      found(hit, !own && (!!rollup || named.length > 1), !!hit?.exactPlace);
    }
  });
  return out;
}

const KEPT = new Set(["id", "project_id", "created_by", "created_at", "extra_metadata", "status"]);
const blank = (value: unknown): boolean => value === null || value === undefined || (typeof value === "string" && !value.trim()) || (Array.isArray(value) && !value.length);

/** The corrected entry as the dashboard will show it: what the correction filled, over what was there. */
export function mergeCorrection<T extends Record<string, unknown>>(existing: T, incoming: Record<string, unknown>): T {
  const merged: Record<string, unknown> = { ...existing };
  for (const [key, value] of Object.entries(incoming)) if (!KEPT.has(key) && !blank(value)) merged[key] = value;
  return merged as T;
}
