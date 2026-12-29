import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn(), active: vi.fn(), load: vi.fn(), forward: vi.fn(), insert: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: () => ({ insert: (row: unknown) => ({ select: () => ({ single: () => mocks.insert(row) }) }) }) },
}));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("@/lib/api-route", () => ({
  apiPost: (options: unknown) => { mocks.post(options); return options; },
  apiGet: (options: unknown) => { mocks.get(options); return options; },
  apiHandlers: (...operations: unknown[]) => operations,
  apiError: (status: number, message: string) => Object.assign(new Error(message), { status }),
}));
vi.mock("@/lib/api-schemas/mobile-access.server", () => ({ requireActiveAccount: mocks.active }));
vi.mock("@/lib/api-schemas/mobile-quiz.server", () => ({
  loadQuizzes: mocks.load,
  forwardKoboRow: mocks.forward,
  koboAttempt: (row: { score: number; max_score: number; percentage: number; submitted_at: string }) => ({ score: row.score, total: row.max_score, percentage: row.percentage, completedAt: row.submitted_at }),
}));
import "@/routes/api/public/mobile/quizzes/index";

const quizId = "22222222-2222-4222-8222-222222222222";
const attemptId = "11111111-1111-4111-8111-111111111111";
const userId = "33333333-3333-4333-8333-333333333333";
const choices = ["A", "B", "C"].map((name) => ({ name, label: name }));
const question = (name: string, correct: string) => ({ name, label: name, group: "g", interventionCode: "ONCHO", type: "select_one", choices, correct: [correct], points: 10, enabled: true });
const quiz = (over: Record<string, unknown> = {}) => ({
  row: { id: quizId, passing_score: 70, open_test_type: "pre_test" },
  admin: false,
  kobo: {
    id: "cfg",
    server_url: "https://kf.kobotoolbox.org",
    form_uid: "aForm",
    api_token: "secret",
    question_config: [question("q1", "B"), question("q2", "C")],
    identity_fields: { nameField: "Name", assessmentField: "assessment_type", interventionField: "intervention", nameChoices: [{ name: "Amina Bello", label: "Amina Bello" }] },
  },
  pre: null,
  post: null,
  koboRows: [],
  summary: { note: null },
  ...over,
});
const input = { attemptId, quizId, test: "pre_test", answers: { q1: "B", q2: "A" }, startedAt: "2026-12-29T08:00:00.000Z", participant: "Amina Bello", section: "ONCHO" };
type Submit = (context: { input: typeof input; supabase: unknown; userId: string; request: Request }) => Promise<Record<string, unknown>>;
const submit = () => (mocks.post.mock.calls[0]?.[0] as { handler: Submit }).handler;
const call = (over: Partial<typeof input> = {}) => submit()({ input: { ...input, ...over }, supabase: {}, userId, request: new Request("https://app.test") });

describe("taking a KoboToolbox-linked quiz in the app", () => {
  beforeEach(() => {
    mocks.active.mockResolvedValue({ name: "Amina Bello", email: "amina@example.org" });
    mocks.forward.mockResolvedValue("sent");
    mocks.insert.mockReset();
    mocks.insert.mockImplementation((row: Record<string, unknown>) => Promise.resolve({ data: { id: "row-1", ...row }, error: null }));
  });

  it("scores on the server, keeps the result under the account and adds it to Kobo", async () => {
    mocks.load.mockResolvedValue([quiz()]);
    const result = await call();
    expect(result).toMatchObject({ score: 10, total: 20, percentage: 50, passed: false, already: false, kobo: "sent", test: "pre_test" });
    const stored = mocks.insert.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(stored).toMatchObject({ kobo_submission_id: `app:${userId}:pre_test`, kobo_uuid: attemptId, assessment_type: "pre", intervention_group: "ONCHO", participant_name: "Amina Bello" });
    expect((stored["raw"] as Record<string, unknown>)["_app_user"]).toBe(userId);
    expect(mocks.forward).toHaveBeenCalledTimes(1);
  });

  it("says so when the copy for Kobo has not got through, without losing the score", async () => {
    mocks.load.mockResolvedValue([quiz()]);
    mocks.forward.mockResolvedValue("waiting");
    expect(await call()).toMatchObject({ percentage: 50, kobo: "waiting" });
  });

  it("refuses a member while the quiz is closed or another test is open", async () => {
    mocks.load.mockResolvedValue([quiz({ row: { id: quizId, passing_score: 70, open_test_type: null } })]);
    await expect(call()).rejects.toMatchObject({ status: 409, message: "This quiz is currently closed." });
    mocks.load.mockResolvedValue([quiz({ row: { id: quizId, passing_score: 70, open_test_type: "post_test" } })]);
    await expect(call()).rejects.toMatchObject({ status: 409 });
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("gives a member who already took the test the result held, never a second attempt", async () => {
    const held = { id: "row-0", kobo_submission_id: `app:${userId}:pre_test`, assessment_type: "pre", score: 20, max_score: 20, percentage: 100, submitted_at: "2026-12-20T08:00:00.000Z", raw: { _app_attempt: "another-attempt", _kobo_sent: true } };
    mocks.load.mockResolvedValue([quiz({ koboRows: [held] })]);
    expect(await call()).toMatchObject({ percentage: 100, already: true });
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("treats the same attempt sent again as the one already scored", async () => {
    const held = { id: "row-0", kobo_submission_id: `app:${userId}:pre_test`, assessment_type: "pre", score: 10, max_score: 20, percentage: 50, submitted_at: "2026-12-29T08:10:00.000Z", raw: { _app_attempt: attemptId, _kobo_sent: false } };
    mocks.load.mockResolvedValue([quiz({ koboRows: [held] })]);
    expect(await call()).toMatchObject({ percentage: 50, already: false });
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("needs a name from the training list and an intervention that can be scored here", async () => {
    mocks.load.mockResolvedValue([quiz()]);
    await expect(call({ participant: "Someone Else" })).rejects.toMatchObject({ status: 400 });
    await expect(call({ section: "LF" })).rejects.toMatchObject({ status: 400 });
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("refuses a quiz the account cannot see or that cannot be scored in the app", async () => {
    mocks.load.mockResolvedValue([]);
    await expect(call()).rejects.toMatchObject({ status: 404 });
    mocks.load.mockResolvedValue([quiz({ summary: { note: "The answers to this quiz are kept in KoboToolbox." } })]);
    await expect(call()).rejects.toMatchObject({ status: 409 });
  });
});
