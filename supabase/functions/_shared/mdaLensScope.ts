export interface MdaLensScope { states: string[]; lgas: string[]; wards: string[]; project_ids: string[]; campaign_types: string[]; effective_project_ids?: string[] | undefined }

const norm = (s: unknown) => {
  const value = String(s ?? "").trim();
  const leaf = value.split("|").pop() ?? value;
  return leaf
    .toLowerCase()
    .replace(/^[a-z]+__/, "")
    .replace(/^[a-z]+_[a-z0-9]+_/, "")
    .replace(/^(c|s)__?/i, "")
    .replace(/\b(state|lga|ward)\b/g, "")
    .replace(/[^a-z0-9]+/g, "");
};


/** True when a row (any object with state/lga-ish fields) is inside the lens scope. */
export function rowInLensScope(
  lens: { states: string[]; lgas: string[]; wards?: string[] | undefined } | null,
  state: unknown,
  lga: unknown,
  ward?: unknown,
): boolean {
  if (!lens) return true;
  const states = (lens.states || []).map(norm).filter(Boolean);
  const lgas = (lens.lgas || []).map(norm).filter(Boolean);
  const wards = (lens.wards || []).map(norm).filter(Boolean);
  const s = norm(state);
  const l = norm(lga);
  const w = norm(ward);
  // Missing evidence at a restricted level is out of scope.
  if (states.length && !states.includes(s)) return false;
  if (lgas.length && !lgas.includes(l)) return false;
  if (wards.length && !wards.includes(w)) return false;
  return true;

}

export const projectInLensScope = (lens: MdaLensScope | null, projectId: unknown): boolean => {
  if (!lens) return true;
  const ids = lens.effective_project_ids ?? lens.project_ids;
  return (!lens.effective_project_ids && ids.length === 0) || ids.includes(String(projectId ?? ""));
};

export function readKoboProject(row: Record<string, unknown>): unknown {
  const match = Object.entries(row || {}).find(([key]) => /^(mda_?)?project_?id$/i.test((key.split("/").pop() || key).replace(/\s+/g, "_")));
  return match?.[1];
}

export const campaignInLensScope = (lens: MdaLensScope | null, campaign: unknown): boolean => {
  if (!lens || lens.campaign_types.length === 0) return true;
  return lens.campaign_types.map(norm).includes(norm(campaign));
};

export function readKoboCampaign(row: Record<string, unknown>): unknown {
  const match = Object.entries(row || {}).find(([key]) => {
    const leaf = key.split("/").pop() || key;
    return /^(mda_?)?campaign_?type$/i.test(leaf.replace(/\s+/g, "_"));
  });
  return match?.[1];
}

/** Pull a State / LGA value out of a (possibly group-prefixed) Kobo row. */
export function readKoboGeo(row: Record<string, unknown>): { state: string; lga: string; ward: string } {
  let state = "";
  let lga = "";
  let ward = "";
  const pick = (leaf: string, level: "state" | "lga" | "ward") =>
    new RegExp(`^((mda|sel|q)_?)?${level}(_?(name|label|select|code))?$`, "i").test(leaf.replace(/\s+/g, "_"));
  for (const [k, v] of Object.entries(row || {})) {
    const leaf = k.split("/").pop() || k;
    if (!state && pick(leaf, "state")) state = String(v ?? "");
    if (!lga && pick(leaf, "lga")) lga = String(v ?? "");
    if (!ward && pick(leaf, "ward")) ward = String(v ?? "");
    if (state && lga && ward) break;
  }

  return { state, lga, ward };
}
