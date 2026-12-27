// Livelihood & economic empowerment targeting.
//
// How a seasoned livelihood officer selects people affected by NTDs for an
// empowerment opportunity, written down so the device can do it consistently
// for a whole register in a second:
//
//   1. Nobody is ranked on opinion. Every person carries a vulnerability score
//      built from five domains that a household economic assessment would look
//      at anyway — economic deprivation, dependency burden, disease and
//      disability burden, social exclusion, and shocks and coping.
//   2. Most of that score is already in the record: registration details
//      (occupation, income source, vulnerability status, disability, living
//      arrangement, caregiver), the disease condition (morbidity stage, acute
//      attacks, surgery status), and follow-up behaviour (missed appointments,
//      home-visit outcomes). The questionnaire only asks what the record cannot
//      answer.
//   3. Vulnerability decides WHO is prioritised. Readiness decides WHAT they
//      are offered — a very vulnerable person with no working capacity is not
//      dropped, they are routed to consumption support and self-care first,
//      then to the productive grant. That is the graduation approach.
//   4. The shortlist respects the number of places available and the inclusion
//      floors the programme committed to (women, persons with disabilities),
//      one place per household, and community spread — exactly the horse-
//      trading a selection committee does on paper.
//
// Everything is deterministic and explained: each score comes with the reasons
// that produced it, so a committee can defend or overturn it.

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { cachedRead, cacheSet, cacheGet } from "./offlineReadCache";
import { offlineMutate, currentUserId } from "./offlineWrite";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as unknown as { from: (t: string) => any };

import type { LivelihoodAssessmentRow, LivelihoodOpportunityRow, TargetingResult } from "./livelihoodScoring";

export * from "./livelihoodScoring";

/* ------------------------------------------------------------------ */
/* Data access                                                         */
/* ------------------------------------------------------------------ */

export const useLivelihoodOpportunities = (projectId?: string) => {
  const [rows, setRows] = useState<LivelihoodOpportunityRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!projectId) { setRows([]); setLoading(false); return; }
    setLoading(true);
    const user = await currentUserId();
    const { data } = await cachedRead<LivelihoodOpportunityRow[]>(`livelihood-opportunities:${user}:${projectId}`, () => db.from("livelihood_opportunities")
      .select("*").eq("project_id", projectId).order("created_at", { ascending: false }));
    setRows((data as LivelihoodOpportunityRow[]) || []);
    setLoading(false);
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);
  return { opportunities: rows, loading, reload: load };
};

export const useLivelihoodAssessments = (projectId?: string, opportunityId?: string) => {
  const [rows, setRows] = useState<LivelihoodAssessmentRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!projectId) { setRows([]); setLoading(false); return; }
    setLoading(true);
    const user = await currentUserId();
    const { data } = await cachedRead<LivelihoodAssessmentRow[]>(`livelihood-assessments:${user}:${projectId}`, async () => {
      const all: LivelihoodAssessmentRow[] = [];
      for (let from = 0; ; from += 1000) {
        const r = await db.from("livelihood_assessments").select("*").eq("project_id", projectId)
          .order("created_at", { ascending: false }).order("id").range(from, from + 999);
        if (r.error) return { data: null, error: r.error };
        all.push(...(r.data || [])); if ((r.data || []).length < 1000) break;
      }
      return { data: all, error: null };
    });
    setRows((data as LivelihoodAssessmentRow[]) || []);
    setLoading(false);
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);

  /** Latest assessment per beneficiary. */
  const byBeneficiary = new Map<string, LivelihoodAssessmentRow>();
  for (const r of rows) if ((!opportunityId || r.opportunity_id === opportunityId) && !byBeneficiary.has(r.beneficiary_id)) byBeneficiary.set(r.beneficiary_id, r);

  return { assessments: rows, byBeneficiary, loading, reload: load };
};

export const saveAssessment = async (payload: {
  id?: string | undefined;
  project_id: string;
  module_id?: string | null | undefined;
  beneficiary_id: string;
  opportunity_id?: string | null | undefined;
  answers: Record<string, unknown>;
  result: TargetingResult;
  decision?: string | undefined;
  decision_notes?: string | null | undefined;
}) => {
  const user = await currentUserId();
  const row = {
    project_id: payload.project_id,
    module_id: payload.module_id || null,
    beneficiary_id: payload.beneficiary_id,
    opportunity_id: payload.opportunity_id || null,
    answers: payload.answers,
    vulnerability_score: payload.result.vulnerability,
    readiness_score: payload.result.readiness,
    priority_band: payload.result.band,
    domain_scores: payload.result.domains,
    recommended_package: payload.result.package,
    decision: payload.decision || "assessed",
    decision_notes: payload.decision_notes || null,
    assessed_by: user || null,
  };
  const saved = await offlineMutate({ table: "livelihood_assessments", action: payload.id ? "update" : "insert", id: payload.id, values: row });
  const key = `livelihood-assessments:${user}:${payload.project_id}`;
  const cached = await cacheGet<LivelihoodAssessmentRow[]>(key) ?? [];
  await cacheSet(key, [{ ...row, id: saved.id, created_at: new Date().toISOString() }, ...cached.filter(r => r.id !== saved.id)]);
};

export const setAssessmentDecision = async (id: string, decision: string, notes?: string, projectId?: string) => {
  const values = { decision, ...(notes !== undefined ? { decision_notes: notes } : {}) };
  await offlineMutate({ table: "livelihood_assessments", action: "update", id, values });
  if (projectId) {
    const key = `livelihood-assessments:${await currentUserId()}:${projectId}`;
    const cached = await cacheGet<LivelihoodAssessmentRow[]>(key) ?? [];
    await cacheSet(key, cached.map(row => row.id === id ? { ...row, ...values } : row));
  }
};

export const saveOpportunity = async (
  payload: Partial<LivelihoodOpportunityRow> & { project_id: string; title: string },
) => {
  const { data: auth } = await supabase.auth.getUser();
  const { id, created_at, ...rest } = payload as Record<string, unknown> & { id?: string | undefined };
  void created_at;
  const q = id
    ? db.from("livelihood_opportunities").update(rest).eq("id", id)
    : db.from("livelihood_opportunities").insert({ ...rest, created_by: auth.user?.id });
  const { error } = await q;
  if (error) throw error;
};
