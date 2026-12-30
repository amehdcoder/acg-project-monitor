import { describe, expect, it } from 'vitest';
import { assessmentAttemptBatch } from './nativeAttempts';
import { participantAnalysis } from './metrics';

const account = '11111111-1111-4111-8111-111111111111';
const member = '22222222-2222-4222-8222-222222222222';
const attempt = (user_id: string, device_key: string | null, participant_name: string | null = null) => ({
  quiz_id: 'quiz', user_id, device_key, participant_name,
  attempt_type: 'pre_test', percentage: 50, completed_at: '2026-12-30T07:00:00Z',
});

describe('assessment dashboard native participants', () => {
  it('looks up only real member UUIDs, without parsing composite phone keys', () => {
    const batch = assessmentAttemptBatch([
      attempt(account, 'device:phone-one', 'Collector One'),
      attempt(member, null), attempt(member, null),
    ]);
    expect(batch.profileIds).toEqual([member]);
    expect(batch.rows[0]?.participant_name).toBe('Collector One');
    expect(batch.rows[1]?.participant_key).toBe(`app:${member}`);
  });

  it('needs no profile lookup when all results come from joined phones', () => {
    expect(assessmentAttemptBatch([attempt(account, 'device:phone-one', 'Collector One')]).profileIds).toEqual([]);
  });

  it('pairs each phone separately and preserves signed-in pre/post identity', () => {
    const pre = [attempt(account, 'device:one', 'One'), attempt(account, 'device:two', 'Two'), attempt(member, null)];
    const post = pre.map(a => ({ ...a, attempt_type: 'post_test', percentage: 80, completed_at: '2026-12-30T08:00:00Z' }));
    const analysis = participantAnalysis(assessmentAttemptBatch([...pre, ...post]).rows);
    expect(analysis).toHaveLength(3);
    expect(analysis.map(p => p.participant_key)).toEqual([`app:${account}:device:one`, `app:${account}:device:two`, `app:${member}`]);
    expect(analysis.map(p => p.gain)).toEqual([30, 30, 30]);
    expect(analysis.map(p => p.name)).toEqual(['One', 'Two', member]);
  });
});