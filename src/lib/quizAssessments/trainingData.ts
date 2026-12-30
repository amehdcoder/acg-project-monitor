// Reads the totals of quizzes linked to logframe training activities. The database returns totals only (never a
// person's score) to the project's own people, so the records dashboard can show them to every member.
import { supabase } from "@/integrations/supabase/client";
import { cachedRead } from "@/lib/programmeModule/offlineReadCache";
import { figuresFromRow, isMeasure, toTrainingIndicators, type TrainingFigures, type TrainingIndicator, type TrainingMeasure } from "./trainingIndicator";

export type { TrainingIndicator };

/** Every linked training activity of the project with its all-time totals; the last copy is kept for offline. */
export async function loadTrainingIndicators(projectId: string): Promise<TrainingIndicator[]> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return [];
  const { data } = await cachedRead<unknown>(`training-indicators:${auth.user.id}:${projectId}`, async () => {
    const result = await supabase.rpc("programme_training_indicators", { _project_id: projectId });
    return { data: result.data ?? null, error: result.error };
  });
  if (data === null || data === undefined) throw new Error("Training results could not be refreshed.");
  return toTrainingIndicators(data);
}

export interface PeriodTraining { figures: TrainingFigures; chosen: TrainingMeasure | null }

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Totals of each linked activity for one report month ("March 2026"): people count in the month they first took part, results in the month of their Post-test. */
export async function loadPeriodTraining(projectId: string, period: string): Promise<Record<string, PeriodTraining>> {
  const match = /^([A-Za-z]+) (\d{4})$/.exec(period.trim());
  const month = match ? MONTHS.indexOf(match[1]!) : -1;
  if (!match || month < 0) return {};
  const year = Number(match[2]);
  const start = new Date(Date.UTC(year, month, 1)).toISOString();
  const end = new Date(Date.UTC(year, month + 1, 1)).toISOString();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return {};
  const { data } = await cachedRead<Record<string, unknown>[]>(`training-period:${auth.user.id}:${projectId}:${start}`, async () => {
    const result = await supabase.rpc("programme_training_metrics", { _project_id: projectId, _start: start, _end: end });
    return { data: (result.data as Record<string, unknown>[] | null) ?? null, error: result.error };
  });
  if (!data) throw new Error("Training totals could not be refreshed.");
  return Object.fromEntries(data.map((row) => [String(row["activity_code"]), { figures: figuresFromRow(row), chosen: isMeasure(row["measure"]) ? row["measure"] : null }]));
}
