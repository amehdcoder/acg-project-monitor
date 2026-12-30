import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn(), active: vi.fn(), load: vi.fn(), forward: vi.fn(), insert: vi.fn(), taken: vi.fn(), drop: vi.fn(), held: vi.fn(), rpc: vi.fn(), actor: vi.fn(), device: vi.fn() }));
vi.mock("@/lib/api-schemas/mobile-device.server", () => ({ deviceActor: mocks.actor }));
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
  quizTraining: async () => null,
  forwardKoboRow: mocks.forward,
  nameTaken: mocks.taken,
  dropKoboRow: mocks.drop,
  scoreForDevice: mocks.device,
  QuizClosed: class QuizClosed extends Error {},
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
    mocks.actor.mockReset();
    mocks.actor.mockResolvedValue(null);
    mocks.active.mockResolvedValue({ name: "Amina Bello", email: "amina@example.org" });
    mocks.forward.mockReset();
    mocks.forward.mockResolvedValue({ kobo: "sent", note: null });
    mocks.taken.mockReset();
    mocks.taken.mockResolvedValue(false);
    mocks.drop.mockReset();
    mocks.drop.mockResolvedValue(undefined);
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
    mocks.forward.mockResolvedValue({ kobo: "waiting", note: "The KoboToolbox form for this quiz is archived." });
    expect(await call()).toMatchObject({ percentage: 50, kobo: "waiting", koboNote: "The KoboToolbox form for this quiz is archived." });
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

  it("holds an administrator to one attempt per test too, and tries the Kobo copy of the first one again", async () => {
    const first = { id: "row-0", kobo_submission_id: "app:an-older-attempt", assessment_type: "pre", score: 20, max_score: 20, percentage: 100, submitted_at: "2026-12-20T08:00:00.000Z", raw: { _app_attempt: "an-older-attempt", _kobo_sent: false } };
    const second = { ...first, id: "row-1", kobo_submission_id: "app:a-later-attempt", percentage: 50, submitted_at: "2026-12-21T08:00:00.000Z", raw: { _app_attempt: "a-later-attempt", _kobo_sent: false } };
    mocks.load.mockResolvedValue([quiz({ admin: true, koboRows: [first, second] })]);
    expect(await call()).toMatchObject({ percentage: 100, already: true, kobo: "sent" });
    expect(mocks.forward.mock.calls.at(-1)?.[1]).toMatchObject({ id: "row-0" });
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("refuses a name that already holds a result for the test, from any account or from Kobo itself", async () => {
    mocks.load.mockResolvedValue([quiz()]);
    mocks.taken.mockResolvedValue(true);
    await expect(call()).rejects.toMatchObject({ status: 409, message: "Amina Bello has already taken the Pre-test of this quiz. Each person takes it once." });
    expect(mocks.taken).toHaveBeenCalledWith(quizId, "pre_test", "amina bello");
    expect(mocks.insert).not.toHaveBeenCalled();
  });

  it("withdraws its own result when another phone kept the same name a moment earlier", async () => {
    mocks.load.mockResolvedValue([quiz()]);
    mocks.taken.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await expect(call()).rejects.toMatchObject({ status: 409 });
    expect(mocks.drop).toHaveBeenCalledWith("row-1");
    expect(mocks.forward).not.toHaveBeenCalled();
  });

  it("uses the account's own name when the quiz has no list of names, once per test", async () => {
    const kobo = { ...quiz().kobo, identity_fields: { nameField: "Name", assessmentField: "assessment_type", interventionField: "intervention" } };
    mocks.load.mockResolvedValue([quiz({ kobo })]);
    expect(await call({ participant: null as never })).toMatchObject({ already: false });
    expect(mocks.taken).toHaveBeenCalledWith(quizId, "pre_test", "amina bello");
    expect((mocks.insert.mock.calls[0]?.[0] as Record<string, unknown>)["participant_name"]).toBe("Amina Bello");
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

describe("taking a quiz written in Amehnities", () => {
  const native = (over: Record<string, unknown> = {}) => quiz({ kobo: null, ...over });
  const attempt = (over: Record<string, unknown> = {}) => ({ id: "attempt-0", score: 8, total_points: 10, percentage: 80, completed_at: "2026-12-20T08:00:00.000Z", started_at: "2026-12-20T07:50:00.000Z", ...over });
  const supabase = () => {
    const chain: Record<string, unknown> = {};
    for (const step of ["select", "eq", "order"]) chain[step] = () => chain;
    chain["limit"] = () => mocks.held();
    return { from: () => chain, rpc: mocks.rpc };
  };
  const take = () => submit()({ input, supabase: supabase(), userId, request: new Request("https://app.test") });

  beforeEach(() => {
    mocks.active.mockResolvedValue({ name: "Amina Bello", email: "amina@example.org" });
    mocks.held.mockReset();
    mocks.rpc.mockReset();
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
  });

  it("shows an account that already took the test the result held, administrators included, and scores nothing new", async () => {
    for (const admin of [false, true]) {
      mocks.load.mockResolvedValue([native({ admin })]);
      mocks.held.mockResolvedValue({ data: [attempt()], error: null });
      expect(await take()).toMatchObject({ attemptId: "attempt-0", percentage: 80, already: true, kobo: null });
    }
    expect(fetch).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("scores a first attempt once", async () => {
    mocks.load.mockResolvedValue([native()]);
    mocks.held.mockResolvedValue({ data: [], error: null });
    mocks.rpc.mockResolvedValue({ data: [{ attempt_id: "attempt-1", score: 5, total_points: 10, percentage: 50 }], error: null });
    expect(await take()).toMatchObject({ attemptId: "attempt-1", percentage: 50, already: false, passed: false });
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
  });
});

describe("a phone that joined the project by code", () => {
  const phone = { key: "device:phone-7", name: "Aisha - Kaugama 3", projectId: quizId };
  beforeEach(() => {
    mocks.active.mockResolvedValue({ name: "Open Collection Kano", email: "collect@devices.test" });
    mocks.actor.mockReset();
    mocks.actor.mockResolvedValue(phone);
    mocks.device.mockReset();
    mocks.insert.mockReset();
    mocks.taken.mockResolvedValue(false);
    mocks.forward.mockResolvedValue({ kobo: "sent", note: null });
    mocks.rpc.mockReset();
  });

  it("keeps its own result on a quiz written in Amehnities, never the shared collection account's", async () => {
    mocks.load.mockResolvedValue([quiz({ kobo: null })]);
    mocks.device.mockResolvedValue({ id: "attempt-9", attempt: { score: 8, total: 10, percentage: 80, completedAt: "2026-12-29T08:05:00Z" }, already: false });
    expect(await call({ device: "t".repeat(64) } as never)).toMatchObject({ attemptId: "attempt-9", percentage: 80, passed: true, already: false });
    expect(mocks.load).toHaveBeenLastCalledWith(expect.anything(), userId, quizId, phone);
    expect(mocks.device.mock.calls[0]?.slice(1, 3)).toEqual([userId, phone]);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("keeps a KoboToolbox-linked attempt under the phone, not the account", async () => {
    mocks.load.mockResolvedValue([quiz()]);
    mocks.insert.mockImplementation((row: Record<string, unknown>) => Promise.resolve({ data: { id: "row-1", quiz_id: quizId, kobo_submission_id: row["kobo_submission_id"], assessment_type: "pre", score: 10, max_score: 20, percentage: 50, submitted_at: "2026-12-29T08:05:00Z", raw: row["raw"] }, error: null }));
    await call({ device: "t".repeat(64) } as never);
    const kept = mocks.insert.mock.calls[0]?.[0] as { kobo_submission_id: string; raw: Record<string, unknown> };
    expect(kept.kobo_submission_id).toBe("app:device:phone-7:pre_test");
    expect(kept.raw["_app_user"]).toBe("device:phone-7");
  });

  it("is refused once its access has ended", async () => {
    mocks.actor.mockRejectedValue(Object.assign(new Error("ended"), { status: 403 }));
    mocks.load.mockResolvedValue([quiz()]);
    await expect(call()).rejects.toMatchObject({ status: 403 });
    expect(mocks.insert).not.toHaveBeenCalled();
  });
});
