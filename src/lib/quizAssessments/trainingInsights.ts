import { meanConfidenceInterval } from "@/lib/statisticalInference";
import type { AssessmentResult } from "./metrics";

export interface TrainingObservation extends AssessmentResult { id?: string | undefined; items?: { key: string; label: string; correct: boolean | null; answer?: string | undefined }[] | undefined }
export interface TrainingQuiz { id: string; title: string; passing_score: number }
const average = (values: number[]) => values.length ? values.reduce((sum, n) => sum + n, 0) / values.length : null;
const phase = (type: string) => type === "pre" || type === "pre_test" ? "pre_test" : type === "post" || type === "post_test" ? "post_test" : null;

export function trainingInsights(rows: TrainingObservation[], quizzes: TrainingQuiz[]) {
  const quizMap = new Map(quizzes.map((q) => [q.id, q]));
  const people = new Map<string, TrainingObservation[]>();
  let invalid = 0;
  for (const row of rows) {
    const type = phase(row.assessment_type);
    if (!quizMap.has(row.quiz_id) || !type || !row.participant_key.trim() || !Number.isFinite(row.percentage) || row.percentage < 0 || row.percentage > 100 || !Number.isFinite(Date.parse(row.submitted_at))) { invalid++; continue; }
    const key = JSON.stringify([row.quiz_id, row.participant_key]);
    const list = people.get(key) ?? [];
    list.push({ ...row, assessment_type: type }); people.set(key, list);
  }
  let repeats = 0, chronology = 0;
  const participants = [...people.entries()].map(([key, list]) => {
    const sorted = list.sort((a, b) => Date.parse(b.submitted_at) - Date.parse(a.submitted_at) || (b.id ?? "").localeCompare(a.id ?? ""));
    const post = sorted.find((r) => r.assessment_type === "post_test") ?? null;
    const pres = sorted.filter((r) => r.assessment_type === "pre_test");
    const pre = pres.find((r) => !post || Date.parse(r.submitted_at) <= Date.parse(post.submitted_at)) ?? null;
    repeats += Math.max(0, pres.length - 1) + Math.max(0, sorted.filter((r) => r.assessment_type === "post_test").length - 1);
    if (post && pres.length && !pre) chronology++;
    const latest = post ?? pre ?? sorted[0];
    const quiz = quizMap.get(latest!.quiz_id);
    const passMark = quiz?.passing_score;
    const validThreshold = typeof passMark === "number" && Number.isFinite(passMark) && passMark >= 0 && passMark <= 100;
    const postPass = post && validThreshold ? post.percentage >= passMark : null;
    const prePass = pre && validThreshold ? pre.percentage >= passMark : null;
    const gain = pre && post ? post.percentage - pre.percentage : null;
    const action = postPass === false ? "Targeted coaching" : post && gain !== null && gain < 0 ? "Review score decline" : !post && pre ? "Collect post-test" : post && !pre ? "Resolve missing baseline" : postPass === true ? "Maintain learning" : "Review pass mark";
    return { key, quiz_id: latest!.quiz_id, quizTitle: quiz?.title ?? "Quiz", name: latest!.participant_name || "Unnamed participant", source: latest!.participant_key.split(":")[0], cohort: latest!.cohort ?? "Not recorded", state: latest!.state ?? "Not recorded", lga: latest!.lga ?? "Not recorded", designation: latest!.designation ?? "Not recorded", pre, post, gain, passMark: validThreshold ? passMark : null, prePass, postPass, action };
  });
  const pairs = participants.filter((p) => p.gain !== null);
  const gains = pairs.map((p) => Number(p.gain));
  const gainCI = gains.length >= 2 ? meanConfidenceInterval(gains) : null;
  const constantGain = gainCI?.sd === 0;
  const pairedPre = average(pairs.map((p) => Number(p.pre?.percentage)));
  const pairedPost = average(pairs.map((p) => Number(p.post?.percentage)));
  const preCount = participants.filter((p) => p.pre).length;
  const postCount = participants.filter((p) => p.post).length;
  const classified = participants.filter((p) => p.postPass !== null);
  const transitions = {
    newlyPassing: pairs.filter((p) => p.prePass === false && p.postPass === true).length,
    sustained: pairs.filter((p) => p.prePass === true && p.postPass === true).length,
    stillBelow: pairs.filter((p) => p.prePass === false && p.postPass === false).length,
    lostPass: pairs.filter((p) => p.prePass === true && p.postPass === false).length,
  };
  const items = new Map<string, { key: string; label: string; quizTitle: string; preN: number; postN: number; preCorrect: number; postCorrect: number; pairs: number; gained: number; lost: number; persistent: number; wrong: Map<string, number> }>();
  for (const p of participants) {
    const preItems = new Map((p.pre?.items ?? []).filter((i) => i.correct !== null).map((i) => [i.key, i]));
    const postItems = new Map((p.post?.items ?? []).filter((i) => i.correct !== null).map((i) => [i.key, i]));
    for (const key of new Set([...preItems.keys(), ...postItems.keys()])) {
      const before = preItems.get(key), after = postItems.get(key);
      const identity = JSON.stringify([p.quiz_id, p.source, key]);
      const item = items.get(identity) ?? { key: identity, label: after?.label ?? before?.label ?? key, quizTitle: p.quizTitle, preN: 0, postN: 0, preCorrect: 0, postCorrect: 0, pairs: 0, gained: 0, lost: 0, persistent: 0, wrong: new Map<string, number>() };
      if (before) { item.preN++; if (before.correct) item.preCorrect++; }
      if (after) { item.postN++; if (after.correct) item.postCorrect++; else if (after.answer?.trim()) item.wrong.set(after.answer, (item.wrong.get(after.answer) ?? 0) + 1); }
      if (before && after) { item.pairs++; if (!before.correct && after.correct) item.gained++; if (before.correct && !after.correct) item.lost++; if (!before.correct && !after.correct) item.persistent++; }
      items.set(identity, item);
    }
  }
  const questionGaps = [...items.values()].map((i) => ({ ...i, wrong: undefined, preRate: i.preN ? 100 * i.preCorrect / i.preN : null, postRate: i.postN ? 100 * i.postCorrect / i.postN : null, pairedGain: i.pairs ? 100 * (i.gained - i.lost) / i.pairs : null, commonWrong: [...i.wrong.entries()].sort((a, b) => b[1] - a[1])[0] ?? null })).sort((a, b) => (a.postRate ?? 101) - (b.postRate ?? 101));
  const actions: { id: string; priority: "Review now" | "Next session" | "Evidence check"; title: string; evidence: string; recommendation: string }[] = [];
  const below = classified.filter((p) => !p.postPass).length;
  if (below) actions.push({ id: "coaching", priority: "Review now", title: "Target support below the pass mark", evidence: `${below} of ${classified.length} classified post-test participants are below their quiz's pass mark.`, recommendation: "Use short practical demonstrations and teach-back; reassess the specific skills before independent practice. A score alone is not a competency certification." });
  if (transitions.lostPass) actions.push({ id: "regression", priority: "Review now", title: "Investigate learners who lost passing status", evidence: `${transitions.lostPass} matched participants passed before training but not afterward.`, recommendation: "Check answer-key changes, test conditions and misunderstood concepts before changing the training programme." });
  const missing = participants.filter((p) => p.pre && !p.post).length;
  if (missing) actions.push({ id: "followup", priority: "Evidence check", title: "Complete the post-test follow-up", evidence: `${missing} baseline participants have no completed post-test.`, recommendation: "Follow up with these participants; do not treat missing results as zero scores or training failure." });
  const missingBaseline = participants.filter((p) => p.post && !p.pre).length;
  if (missingBaseline) actions.push({ id: "baseline", priority: "Evidence check", title: "Resolve post-tests without a usable baseline", evidence: `${missingBaseline} post-test participants cannot be paired to a preceding baseline.`, recommendation: "Check identifiers and dates against the original baseline records. Do not administer a later baseline and label it pre-training evidence." });
  const gaps = questionGaps.filter((i) => i.postN >= 5 && i.postRate !== null && i.postRate < 70).slice(0, 3);
  for (const i of gaps) actions.push({ id: i.key, priority: "Next session", title: `Revisit: ${i.label}`, evidence: `${i.postCorrect}/${i.postN} correct after training; ${i.persistent} matched learners missed this item both times.`, recommendation: "Check the question wording and reviewed answer key, then use a worked example and a short reassessment. The 70% item-review flag is an advisory threshold, not this quiz's pass mark." });
  if (pairs.length < 5 || chronology || invalid) actions.push({ id: "evidence", priority: "Evidence check", title: "Strengthen the evidence before major changes", evidence: `${pairs.length} complete pairs; ${chronology} out-of-order baselines; ${invalid} invalid or unfinished observations excluded.`, recommendation: "Confirm participant identifiers, completion dates and comparable pre/post test content. Small samples support individual review, not confident programme-wide conclusions." });
  if (pairs.length >= 5 && gainCI && gainCI.ciHigh < 0) actions.push({ id: "decline", priority: "Review now", title: "Review the negative learning signal", evidence: `Matched mean change is ${Number(average(gains)).toFixed(1)} percentage points; the gain interval is below zero.`, recommendation: "Review assessment comparability, answer keys and delivery conditions; discuss the difficult concepts with learners before redesigning the session. Do not attribute the decline to training alone." });
  if (pairs.length >= 5 && gainCI && gainCI.ciLow > 0 && !below) actions.push({ id: "sustain", priority: "Next session", title: "Retain effective teaching and check retention", evidence: `Matched mean gain is ${Number(average(gains)).toFixed(1)} percentage points across ${pairs.length} pairs.`, recommendation: "Keep the successful exercises and plan a later skills check. Pre/post association does not prove training alone caused the gain." });
  return { participants, pairs, preCount, postCount, pairedPre, pairedPost, gain: average(gains), gainCI, constantGain, effectSize: gainCI && gainCI.sd > 0 ? gainCI.mean / gainCI.sd : null, improved: gains.filter((g) => g > 0).length, declined: gains.filter((g) => g < 0).length, unchanged: gains.filter((g) => g === 0).length, coverage: preCount ? 100 * pairs.length / preCount : null, classified: classified.length, postPassRate: classified.length ? 100 * classified.filter((p) => p.postPass).length / classified.length : null, transitions, questionGaps, actions, invalid, repeats, chronology };
}