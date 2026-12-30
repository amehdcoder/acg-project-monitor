import type { AssessmentResult } from './metrics';

interface NativeAttempt {
  quiz_id: string;
  user_id: string;
  device_key: string | null;
  participant_name: string | null;
  attempt_type: string;
  percentage: number | null;
  completed_at: string | null;
}

export function assessmentAttemptBatch(attempts: NativeAttempt[]) {
  // Profile lookups use actual account UUIDs, never composite participant keys.
  // Joined phones retain their collector names, not the collection account profile.
  const profileIds = [...new Set(attempts.filter(a => !a.device_key).map(a => a.user_id))];
  const rows: AssessmentResult[] = attempts.map(a => ({
    quiz_id: a.quiz_id,
    participant_key: a.device_key ? `app:${a.user_id}:${a.device_key}` : `app:${a.user_id}`,
    participant_name: a.participant_name || a.user_id,
    assessment_type: a.attempt_type,
    percentage: Number(a.percentage),
    submitted_at: a.completed_at || '',
  }));
  return { rows, profileIds };
}