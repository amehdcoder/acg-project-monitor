/**
 * Two-way reconciliation between KoboToolbox and `quiz_kobo_submissions`.
 *
 * KoboToolbox REST Services only push *new/edited* submissions — deletions and
 * some edits never reach the webhook. This module pulls the authoritative list
 * of submissions straight from Kobo, re-plays every payload through the
 * scoring webhook (so edited questions/responses are re-scored), then removes
 * any local row whose Kobo submission no longer exists. Realtime on
 * `quiz_kobo_submissions` propagates both effects to the dashboard instantly.
 */
import { supabase } from "@/integrations/supabase/client";
import { isIdentityQuestion } from "./scoring";
import type { QuizKoboConfig } from "@/hooks/useQuizKobo";


export interface FullSyncResult {
  fetched: number;
  saved: number;
  deleted: number;
  cleanedConfig: boolean;
}

/**
 * Drop identity/classification rows (Name of Independent Monitor, Assessment
 * type, MDA intervention) and blank rows from a stored question config — they
 * must never contribute points, otherwise a perfect score reads 100/101 = 99%.
 */
export async function sanitizeQuestionConfig(config: QuizKoboConfig): Promise<boolean> {
  const questions = config.question_config ?? [];
  const cleaned = questions.filter((q) => !isIdentityQuestion(q, config.identity_fields));
  if (cleaned.length === questions.length) return false;
  const { error } = await supabase
    .from("quiz_kobo_configs")
    .update({ question_config: cleaned as unknown as any })
    .eq("id", config.id).select("id").single();
  if (error) throw error;
  return true;
}

const PAGE = 200;

export async function fullSyncKobo(config: QuizKoboConfig): Promise<FullSyncResult> {
  const cleanedConfig = await sanitizeQuestionConfig(config).catch(() => false);
  if (!config.has_webhook_secret) return { fetched: 0, saved: 0, deleted: 0, cleanedConfig };

  const liveIds = new Set<string>();
  let fetched = 0;
  let saved = 0;
  // Tracks whether every page request succeeded. Deletions may only be applied
  // when we hold a complete, authoritative picture of the Kobo form — a partial
  // fetch must never wipe local rows.
  let pagesOk = true;
  // True only once Kobo answered with a short or empty page: a full last page at the cap is not the end.
  let exhausted = false;

  try {
    for (let page = 0; page <= 50; page += 1) {
      const { data, error } = await supabase.functions.invoke("kobo-form-manager", {
        body: {
          action: "fetch_submissions",
          quiz_id: config.quiz_id,
          server_url: config.server_url,
          form_uid: config.form_uid,
          page_size: PAGE,
          page,
        },
      });
      if (error) throw new Error(error.message);
      if ((data as any)?.error) throw new Error((data as any).detail || (data as any).error);

      const results: any[] = Array.isArray((data as any)?.results) ? (data as any).results : [];
      if (!results.length) { exhausted = true; break; }
      fetched += results.length;
      for (const r of results) {
        const id = String(r?._id ?? r?.["meta/instanceID"] ?? r?._uuid ?? "");
        if (id) liveIds.add(id);
      }

      // Re-play every payload through the scoring webhook so edits made on
      // KoboToolbox (changed answers, corrected names) are re-scored locally.
      // Re-scoring runs server-side so the webhook secret never reaches the browser.
      const { data: replay } = await supabase.functions.invoke("kobo-form-manager", {
        body: { action: "quiz_replay", quiz_id: config.quiz_id, results },
      });
      saved += Number((replay as any)?.saved ?? 0);

      if (results.length < PAGE) { exhausted = true; break; }
    }
  } catch (e) {
    pagesOk = false;
    throw e;
  }

  // Remove local rows deleted on KoboToolbox. This must also run when Kobo now
  // returns ZERO submissions (every submission deleted there) — the previous
  // `fetched > 0` guard left orphaned rows on the dashboard forever.
  let deleted = 0;
  if (pagesOk && exhausted) {
    const { data: local } = await supabase
      .from("quiz_kobo_submissions")
      .select("id, kobo_submission_id")
      .eq("quiz_id", config.quiz_id)
      .limit(5000);
    const stale = (local ?? [])
      // Attempts taken in the mobile app are kept under an `app:` id and are never judged against Kobo's list.
      .filter((r: any) => !String(r.kobo_submission_id).startsWith("app:") && !liveIds.has(String(r.kobo_submission_id)))
      .map((r: any) => r.id as string);
    for (let i = 0; i < stale.length; i += 100) {
      const chunk = stale.slice(i, i + 100);
      const { error } = await supabase.from("quiz_kobo_submissions").delete().in("id", chunk);
      if (!error) deleted += chunk.length;
    }
  }


  const { error: syncError } = await supabase
    .from("quiz_kobo_configs")
    .update({ last_sync_at: new Date().toISOString() })
    .eq("id", config.id).select("id").single();
  if (syncError) throw syncError;

  return { fetched, saved, deleted, cleanedConfig };
}
