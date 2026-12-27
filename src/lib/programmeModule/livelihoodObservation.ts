// What a ground verifier records at the door, as plain rules shared by the web app and the phone's server operations.

export const FINDINGS = [
  { value: "confirmed", label: "Confirmed — as the record says", tone: "success" as const },
  { value: "worse", label: "Worse off than the record says", tone: "danger" as const },
  { value: "better", label: "Better off than the record says", tone: "warning" as const },
  { value: "not_found", label: "Not found at the address", tone: "neutral" as const },
  { value: "relocated", label: "Has moved away", tone: "neutral" as const },
  { value: "refused", label: "Refused the visit", tone: "neutral" as const },
  { value: "ineligible", label: "Not eligible (duplicate, deceased, other programme)", tone: "danger" as const },
];

export const RECOMMENDATIONS = [
  { value: "enrol", label: "Enrol — proceed to the opportunity" },
  { value: "enrol_with_support", label: "Enrol, but with care or documents sorted first" },
  { value: "waitlist", label: "Move to the waitlist" },
  { value: "replace", label: "Replace with the next person on the list" },
  { value: "reassess", label: "Re-assess — the record does not match the home" },
  { value: "refer_safeguarding", label: "Refer to the safeguarding officer" },
];

export const VERIFIER_ROLES = [
  { value: "cdd", label: "Community-directed distributor" },
  { value: "focal_person", label: "Facility focal person" },
  { value: "chew", label: "Community health worker" },
  { value: "livelihood_officer", label: "Livelihood officer" },
  { value: "supervisor", label: "Supervisor / M&E" },
  { value: "committee", label: "Community selection committee" },
];

/* ------------------------------------------------------------------ */
/* What the verifier can see at the door                               */
/* ------------------------------------------------------------------ */

export interface ObservationField {
  name: string;
  label: string;
  hint?: string | undefined;
  options: { value: string; label: string; weight: number }[];
}

const ob = (
  name: string, label: string, options: [string, string, number][], hint?: string,
): ObservationField => ({
  name, label, hint,
  options: options.map(([value, l, weight]) => ({ value, label: l, weight })),
});

/**
 * Ten things a verifier can confirm with their own eyes in fifteen minutes.
 * No hearsay, no repeated questionnaire — only what is visible or countable.
 */
export const OBSERVATION_FIELDS: ObservationField[] = [
  ob("shelter_seen", "Condition of the dwelling", [
    ["none", "No dwelling of their own", 1],
    ["poor", "Leaking, mud or makeshift", 0.8],
    ["basic", "Basic but sound", 0.4],
    ["good", "Good condition", 0],
  ]),
  ob("cooking_seen", "Food being prepared / stored in the home", [
    ["nothing", "Nothing to cook today", 1],
    ["one_day", "Enough for today only", 0.7],
    ["week", "Stock for about a week", 0.3],
    ["ample", "Ample stock", 0],
  ]),
  ob("assets_seen", "Productive assets seen (stock, tools, livestock, land)", [
    ["none", "None", 1], ["one", "One", 0.7], ["few", "Two or three", 0.35], ["many", "Several", 0],
  ]),
  ob("working_seen", "Was the person working or able to work?", [
    ["bedbound", "Bed-bound", 1],
    ["not_working", "Not working, though at home", 0.8],
    ["light", "Doing light work", 0.45],
    ["working", "Working normally", 0.1],
  ]),
  ob("limb_seen", "Condition of the affected limb / eye / skin", [
    ["severe", "Severe — open wound, gross swelling, blind", 1],
    ["moderate", "Moderate, visibly limiting", 0.65],
    ["mild", "Mild", 0.3],
    ["none", "No visible problem", 0],
  ]),
  ob("dependants_seen", "Dependants present in the compound", [
    ["five_plus", "Five or more", 1], ["three_four", "Three or four", 0.7],
    ["one_two", "One or two", 0.4], ["none", "None", 0],
  ]),
  ob("children_school", "School-age children at home during school hours", [
    ["all", "All at home", 1], ["some", "Some at home", 0.6], ["none", "All in school", 0],
  ]),
  ob("water_seen", "Water and sanitation at the home", [
    ["none", "No safe water, no latrine", 1],
    ["one", "One of the two", 0.6],
    ["both", "Both available", 0],
  ]),
  ob("support_seen", "Other support reaching this household", [
    ["none", "None from anyone", 1],
    ["family", "Family help only", 0.6],
    ["programme", "Already on another programme", 0.1],
  ]),
  ob("neighbour_view", "What neighbours / community leaders say about need", [
    ["most_needy", "Among the most needy here", 1],
    ["needy", "Needy", 0.7],
    ["average", "About average for the community", 0.35],
    ["not_needy", "Not among the needy", 0],
  ], "A community check stops a well-connected name from crowding out a poorer one."),
];

/** Observed vulnerability, 0–100, from what was seen. */
export const scoreObservation = (observed: Record<string, unknown>): { score: number; answered: number } => {
  const values: number[] = [];
  for (const f of OBSERVATION_FIELDS) {
    const v = observed[f.name];
    if (v === undefined || v === null || v === "") continue;
    const opt = f.options.find((o) => o.value === String(v));
    if (opt) values.push(opt.weight);
  }
  if (!values.length) return { score: 0, answered: 0 };
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const worst = Math.max(...values);
  return { score: Math.round(Math.max(0, Math.min(1, mean * 0.7 + worst * 0.3)) * 100), answered: values.length };
};

