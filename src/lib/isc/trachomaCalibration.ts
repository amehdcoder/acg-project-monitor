/**
 * Calibration of the transmission model to every LGA's recorded TF surveys,
 * summarised for the dashboard.
 *
 * The fit itself (`fitHistory`) lives with the model. This module runs it for
 * all LGAs in scope, counts what was and was not reproduced, and prepares the
 * fitted curve for drawing. It reads only the survey record, so any LGA gains
 * a calibration as soon as it has two TF surveys, and loses nothing when the
 * supervision feed refreshes: fits are held by the content of the record.
 *
 * With one transmission level per interval the curve meets each survey by
 * construction. That shows the model can describe the record; it is not a
 * test of prediction, which is what the backward check is for.
 */
import type { LgaFindings } from "./trachomaAnalysis";
import { HISTORY, MODEL, calibrate, fitHistory, simulate, stateAt, type FittedInterval, type HistoryFit } from "./trachomaTransmissionModel";

export interface CalibratedLga {
  key: string; state: string; lga: string; fit: HistoryFit;
  /** The latest fitted level exceeds the one that sustains the latest TF, so the projection carries it forward. */
  carried: boolean;
}
export interface CalibrationRow extends FittedInterval { id: string; key: string; state: string; lga: string; latest: boolean }
export interface CalibrationSummary {
  lgas: CalibratedLga[];
  rows: CalibrationRow[];
  intervals: number; reproduced: number; maxAbsDifference: number;
  unreached: CalibrationRow[];
  treatment: Record<FittedInterval["treatment"], number>;
  carried: CalibratedLga[];
  /** LGAs with exactly one TF survey, and with none: not yet calibrated. */
  oneSurvey: number; noSurvey: number;
  /** Root-mean-square difference when one level is held over an LGA's whole record, pooled over LGAs with three or more surveys. */
  constantRmse: number | null; constantLgas: number;
}

const HELD = new WeakMap<LgaFindings[], CalibrationSummary>();

export function calibrateToSurveys(lgas: LgaFindings[]): CalibrationSummary {
  const held = HELD.get(lgas);
  if (held) return held;
  const out: CalibratedLga[] = [], rows: CalibrationRow[] = [];
  let oneSurvey = 0, noSurvey = 0, sq = 0, n = 0, constantLgas = 0;
  for (const l of lgas) {
    const fit = fitHistory(l.surveys);
    if (!fit.intervals.length) { if (fit.surveys.length) oneSurvey++; else noSurvey++; continue; }
    const last = fit.intervals[fit.intervals.length - 1];
    out.push({ key: l.key, state: l.state, lga: l.lga, fit, carried: last!.beta > calibrate(last!.observed).beta * 1.001 });
    fit.intervals.forEach((iv) => rows.push({ ...iv, id: `${l.key}|${iv.from.survey_year}|${iv.to.survey_year}`, key: l.key, state: l.state, lga: l.lga, latest: iv === last }));
    if (fit.constant) { constantLgas++; fit.constant.modelTf.forEach((v, k) => { sq += (v - fit.intervals[k]!.observed) ** 2; n++; }); }
  }
  const count = (t: FittedInterval["treatment"]) => rows.filter((r) => r.treatment === t).length;
  const summary: CalibrationSummary = {
    lgas: out, rows, intervals: rows.length, reproduced: rows.filter((r) => r.reproduced).length,
    maxAbsDifference: rows.reduce((m, r) => Math.max(m, Math.abs(r.difference)), 0),
    unreached: rows.filter((r) => !r.reproduced),
    treatment: { recorded: count("recorded"), surveillance: count("surveillance"), unknown: count("unknown") },
    carried: out.filter((x) => x.carried), oneSurvey, noSurvey,
    constantRmse: n ? Math.sqrt(sq / n) : null, constantLgas,
  };
  HELD.set(lgas, summary);
  return summary;
}

export interface CurvePoint { year: number; tf: number }
export interface FittedCurve { segments: { interval: FittedInterval; points: CurvePoint[] }[]; constant: CurvePoint[] | null }

/** The fitted trajectory through an LGA's surveys, and the single-level comparison, in calendar years. */
export function fittedCurve(fit: HistoryFit): FittedCurve {
  const path = (iv: FittedInterval, start = iv.start, beta = iv.beta) =>
    simulate({ start, beta, weeks: iv.weeks, roundWeeks: iv.roundWeeks, coverage: HISTORY.uptake / 100, efficacy: MODEL.efficacy, sampleEvery: 4 });
  const segments = fit.intervals.map((iv) => ({ interval: iv, points: path(iv).map((p) => ({ year: iv.from.survey_year + p.week / 52, tf: p.tf })) }));
  let constant: CurvePoint[] | null = null;
  if (fit.constant && fit.intervals.length) {
    constant = [];
    let c = stateAt(calibrate(fit.surveys[0]!.tf_prevalence!).state, fit.surveys[0]!.tf_prevalence!);
    for (const iv of fit.intervals) {
      const pts = path(iv, c, fit.constant.beta), end = pts[pts.length - 1];
      constant.push(...pts.map((p) => ({ year: iv.from.survey_year + p.week / 52, tf: p.tf })));
      c = { s: end!.s, i: end!.i, a: end!.a, d: end!.d };
    }
  }
  return { segments, constant };
}
