// Ground verification of the livelihood shortlist — and the judgement the
// system forms from it.
//
// A shortlist produced from records is a proposal, not a decision. A verifier
// goes to the house, sees what is actually there, and records it. Those visits
// are then used the way an experienced officer uses experience:
//
//   1. Every visit produces an OBSERVED vulnerability, scored from what the eye
//      can confirm at the door (shelter, cooking pot, assets, work, dependants,
//      the limb). That is the ground truth.
//   2. The system compares what it predicted with what was seen, and learns a
//      correction — overall, per community, per band, and for people whose
//      score rests only on the record because no questionnaire was done. The
//      correction is shrunk towards zero until enough visits support it, so a
//      single surprising house never rewrites the model.
//   3. Corrected scores re-rank the list automatically, and every adjustment is
//      stated in plain words, so the committee can see why the machine changed
//      its mind.
//   4. The system also decides WHO to send the verifier to next: people near
//      the cut-off line, people scored on record alone, and communities where
//      it has been wrong before — the same instinct a supervisor has about
//      which names on a list to spot-check.

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { TargetingResult } from "./livelihood";
import { cachedRead } from "./offlineReadCache";
import { offlineMutate, currentUserId } from "./offlineWrite";
import { listQueued } from "./offlineQueue";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as { from: (t: string) => any };

/* ------------------------------------------------------------------ */
/* Rows                                                                */
/* ------------------------------------------------------------------ */

export interface LivelihoodVerificationRow {
  id: string;
  project_id: string;
  module_id: string | null;
  opportunity_id: string | null;
  beneficiary_id: string;
  assessment_id: string | null;
  visit_date: string;
  verifier_id: string | null;
  verifier_name: string | null;
  verifier_role: string | null;
  latitude: number | null;
  longitude: number | null;
  finding: string;
  observed: Record<string, unknown>;
  observed_vulnerability: number | null;
  predicted_vulnerability: number | null;
  recommendation: string | null;
  notes: string | null;
  created_at: string;
}

export * from "./livelihoodObservation";

/* ------------------------------------------------------------------ */
/* Learning from the visits                                            */
/* ------------------------------------------------------------------ */

const CONFIDENCE_PRIOR = 8;

export interface Calibration {
  visits: number;
  usable: number;
  /** Mean signed error (predicted − observed). Positive = the system over-scores. */
  bias: number;
  /** Mean absolute error, in points. */
  error: number;
  /** Share of visits where the ground agreed with the record. */
  agreement: number;
  confidence: number;
  byCommunity: Record<string, { n: number; bias: number }>;
  byBand: Record<string, { n: number; bias: number }>;
  /** Bias for people scored on the record alone (no questionnaire). */
  recordOnlyBias: number;
  recordOnlyN: number;
  /** Ground-truth verdicts that override any score. */
  disqualified: Set<string>;
  verified: Map<string, LivelihoodVerificationRow>;
  lessons: string[];
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

const shrink = (bias: number, n: number) => (n ? bias * (n / (n + CONFIDENCE_PRIOR)) : 0);

/**
 * Turns the visit history into the judgement the system applies from now on.
 * Deliberately conservative: corrections only grow as the evidence grows.
 */
export const learnFromVerifications = (
  rows: LivelihoodVerificationRow[],
  communityOf: (beneficiaryId: string) => string,
  completenessOf: (beneficiaryId: string) => number,
): Calibration => {
  // Newest visit per person wins — a place can be re-verified.
  const latest = new Map<string, LivelihoodVerificationRow>();
  for (const r of [...rows].sort((a, b) => (a.created_at < b.created_at ? -1 : 1))) {
    latest.set(r.beneficiary_id, r);
  }
  const visits = [...latest.values()];
  const usable = visits.filter(
    (v) => v.observed_vulnerability != null && v.predicted_vulnerability != null
      && ["confirmed", "worse", "better"].includes(v.finding),
  );

  const errors = usable.map((v) => (v.predicted_vulnerability as number) - (v.observed_vulnerability as number));
  const bias = mean(errors);
  const error = mean(errors.map(Math.abs));
  const agreement = visits.length
    ? visits.filter((v) => v.finding === "confirmed").length / visits.length
    : 0;

  const byCommunity: Calibration["byCommunity"] = {};
  const byBand: Calibration["byBand"] = {};
  const recordOnly: number[] = [];

  for (const v of usable) {
    const e = (v.predicted_vulnerability as number) - (v.observed_vulnerability as number);
    const c = communityOf(v.beneficiary_id) || "—";
    (byCommunity[c] ||= { n: 0, bias: 0 });
    byCommunity[c].n += 1;
    byCommunity[c].bias += e;
    const band = String((v.observed as Record<string, unknown>)["__band"] || "") || "unknown";
    (byBand[band] ||= { n: 0, bias: 0 });
    byBand[band].n += 1;
    byBand[band].bias += e;
    if (completenessOf(v.beneficiary_id) < 25) recordOnly.push(e);
  }
  for (const k of Object.keys(byCommunity)) byCommunity[k]!.bias /= byCommunity[k]!.n;
  for (const k of Object.keys(byBand)) byBand[k]!.bias /= byBand[k]!.n;

  const disqualified = new Set(
    visits.filter((v) => ["ineligible", "relocated"].includes(v.finding)).map((v) => v.beneficiary_id),
  );

  const lessons: string[] = [];
  const n = usable.length;
  if (!visits.length) {
    lessons.push("No ground verification yet — the ranking is still the record's opinion, not a confirmed list.");
  } else {
    lessons.push(
      `${visits.length} household${visits.length === 1 ? "" : "s"} verified on the ground; the record matched what was seen in ${Math.round(agreement * 100)}% of them.`,
    );
    if (n >= 3) {
      const b = shrink(bias, n);
      if (b > 4) lessons.push(`The scoring runs about ${Math.round(b)} points too generous — every score is now pulled down by that much until visits say otherwise.`);
      else if (b < -4) lessons.push(`The scoring understates need by about ${Math.round(-b)} points — every score is now lifted by that much.`);
      else lessons.push("Scores match the ground closely; no overall correction is being applied.");
      lessons.push(`Typical distance between the score and what the verifier found is ${Math.round(error)} points.`);
    } else {
      lessons.push("Too few visits to correct the scoring yet — at least three are needed before the system adjusts itself.");
    }
    const worstCommunity = Object.entries(byCommunity)
      .filter(([, v]) => v.n >= 3)
      .sort((a, b) => Math.abs(b[1].bias) - Math.abs(a[1].bias))[0];
    if (worstCommunity && Math.abs(worstCommunity[1].bias) > 8) {
      lessons.push(
        `In ${worstCommunity[0]} the record is consistently ${worstCommunity[1].bias > 0 ? "kinder" : "harsher"} than the home visit, so scores there are adjusted separately.`,
      );
    }
    if (recordOnly.length >= 3 && Math.abs(mean(recordOnly)) > 6) {
      lessons.push(
        `People scored from the file alone come out ${mean(recordOnly) > 0 ? "too high" : "too low"} — they are corrected and pushed to the top of the verification queue.`,
      );
    }
    if (disqualified.size) {
      lessons.push(`${disqualified.size} name${disqualified.size === 1 ? " was" : "s were"} removed outright after the visit (moved away or not eligible).`);
    }
  }

  return {
    visits: visits.length,
    usable: n,
    bias,
    error,
    agreement,
    confidence: Math.round((n / (n + CONFIDENCE_PRIOR)) * 100),
    byCommunity,
    byBand,
    recordOnlyBias: mean(recordOnly),
    recordOnlyN: recordOnly.length,
    disqualified,
    verified: latest,
    lessons,
  };
};

export interface AdjustedResult extends TargetingResult {
  /** Score before the system corrected itself. */
  predicted: number;
  /** Points added or removed by learning and by the visit itself. */
  adjustment: number;
  verification: LivelihoodVerificationRow | null;
  verdict: "unverified" | "confirmed" | "worse" | "better" | "removed" | "unreachable";
  /** Why the number moved. */
  adjustmentReasons: string[];
  /** 0–100: how sure the system is about this person's number. */
  certainty: number;
}

/**
 * Applies everything learned to one person's score.
 *
 * A verified person keeps the ground truth, blended towards the record only as
 * far as the questionnaire supports it. An unverified person is corrected by
 * the learned bias for their community and band. Nobody verified as gone or
 * ineligible stays on the list.
 */
export const applyCalibration = (
  r: TargetingResult,
  cal: Calibration,
): AdjustedResult => {
  const v = cal.verified.get(r.beneficiaryId) || null;
  const reasons: string[] = [];
  let score = r.vulnerability;
  let verdict: AdjustedResult["verdict"] = "unverified";
  let certainty = Math.round(35 + r.completeness * 0.45);

  if (v) {
    if (["ineligible", "relocated"].includes(v.finding)) {
      verdict = "removed";
      certainty = 100;
      reasons.push(v.finding === "relocated" ? "Verified as moved away." : "Verified as not eligible.");
    } else if (["not_found", "refused"].includes(v.finding)) {
      verdict = "unreachable";
      certainty = 55;
      reasons.push(v.finding === "refused" ? "Refused the verification visit." : "Not found at the address.");
    } else if (v.observed_vulnerability != null) {
      verdict = v.finding as AdjustedResult["verdict"];
      // Ground truth carries most of the weight; the file still counts for the
      // things a visit cannot see (income history, clinical record).
      score = Math.round(v.observed_vulnerability * 0.7 + r.vulnerability * 0.3);
      certainty = 92;
      const diff = score - r.vulnerability;
      reasons.push(
        diff === 0
          ? "Home visit agreed with the record."
          : `Home visit ${diff > 0 ? "raised" : "lowered"} the score by ${Math.abs(diff)} points.`,
      );
    }
  } else if (cal.usable >= 3) {
    const communityBias = cal.byCommunity[r.community];
    const b = communityBias && communityBias.n >= 3
      ? shrink(communityBias.bias, communityBias.n)
      : shrink(cal.bias, cal.usable);
    let delta = -b;
    if (r.completeness < 25 && cal.recordOnlyN >= 3) delta += -shrink(cal.recordOnlyBias, cal.recordOnlyN) * 0.5;
    if (Math.abs(delta) >= 1) {
      score = Math.max(0, Math.min(100, Math.round(score + delta)));
      reasons.push(
        `Corrected by ${delta > 0 ? "+" : ""}${Math.round(delta)} from what verifiers found in ${communityBias && communityBias.n >= 3 ? r.community : "this project"}.`,
      );
    }
    certainty = Math.min(80, certainty + Math.round(cal.confidence * 0.15));
  }

  const band: TargetingResult["band"] =
    score >= 75 ? "extreme" : score >= 60 ? "high" : score >= 40 ? "moderate" : "low";

  return {
    ...r,
    vulnerability: score,
    band,
    predicted: r.vulnerability,
    adjustment: score - r.vulnerability,
    verification: v,
    verdict,
    adjustmentReasons: reasons,
    certainty,
    flags: verdict === "removed"
      ? [...r.flags, "Removed after verification"]
      : verdict === "unreachable"
        ? [...r.flags, "Could not be verified"]
        : r.flags,
    consentGiven: verdict === "removed" ? false : r.consentGiven,
  };
};

/**
 * Who the verifier should visit next: the names where a mistake would actually
 * change who gets a place — around the cut-off line, thin records first, and
 * communities the system has already been wrong about.
 */
export const verificationQueue = (
  ranked: AdjustedResult[],
  places: number,
  cal: Calibration,
): { result: AdjustedResult; priority: number; why: string }[] => {
  const cut = ranked[Math.max(0, places - 1)]?.vulnerability ?? 0;
  return ranked
    .filter((r) => !r.verification)
    .map((r) => {
      let priority = 0;
      const why: string[] = [];
      const distance = Math.abs(r.vulnerability - cut);
      if (distance <= 8) { priority += 45; why.push("sits on the cut-off line"); }
      else if (distance <= 16) { priority += 25; why.push("close to the cut-off"); }
      if (r.completeness < 25) { priority += 30; why.push("scored from the file only"); }
      else if (r.completeness < 60) { priority += 15; why.push("assessment incomplete"); }
      const cb = cal.byCommunity[r.community];
      if (cb && cb.n >= 3 && Math.abs(cb.bias) > 8) { priority += 20; why.push(`${r.community} has been misread before`); }
      if (r.band === "extreme") { priority += 10; why.push("claims extreme vulnerability"); }
      return { result: r, priority, why: why.join(", ") || "routine spot-check" };
    })
    .sort((a, b) => b.priority - a.priority);
};

/* ------------------------------------------------------------------ */
/* Data access                                                         */
/* ------------------------------------------------------------------ */

export const useLivelihoodVerifications = (projectId?: string) => {
  const [rows, setRows] = useState<LivelihoodVerificationRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!projectId) { setRows([]); setLoading(false); return; }
    setLoading(true);
    const { data } = await cachedRead<LivelihoodVerificationRow[]>(`livelihood-verifications:${projectId}`, () => db.from("livelihood_verifications")
      .select("*").eq("project_id", projectId)
      .order("created_at", { ascending: false }).limit(2000));
    if (data) {
      const next = new Map(data.map(r => [r.id, r]));
      for (const item of listQueued()) {
        const op = item.payload as { table?: string | undefined; action?: string | undefined; id?: string | undefined; values?: LivelihoodVerificationRow | undefined };
        if (item.kind !== "op" || op.table !== "livelihood_verifications" || !op.values) continue;
        const id = op.id || op.values.id;
        if (op.values.project_id === projectId || next.has(id)) next.set(id, { ...next.get(id), ...op.values, id } as LivelihoodVerificationRow);
      }
      setRows([...next.values()]);
    }
    setLoading(false);
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);
  return { verifications: rows, loading, reload: load };
};

export const saveVerification = async (payload: {
  id?: string | undefined;
  project_id: string;
  module_id?: string | null | undefined;
  opportunity_id?: string | null | undefined;
  beneficiary_id: string;
  assessment_id?: string | null | undefined;
  visit_date: string;
  verifier_name?: string | null | undefined;
  verifier_role?: string | null | undefined;
  latitude?: number | null | undefined;
  longitude?: number | null | undefined;
  finding: string;
  observed: Record<string, unknown>;
  observed_vulnerability: number | null;
  predicted_vulnerability: number | null;
  recommendation?: string | null | undefined;
  notes?: string | null | undefined;
}) => {
  const { id, ...rest } = payload;
  const row = { ...rest, verifier_id: await currentUserId() || null, ...(!id ? { created_at: new Date().toISOString() } : {}) };
  return offlineMutate({ table: "livelihood_verifications", action: id ? "update" : "insert", id, values: row });
};
