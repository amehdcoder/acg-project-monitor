import { beforeEach, describe, expect, it, vi } from "vitest";
import { QuizDetail } from "@/lib/api-schemas/mobile-quiz";

const mocks = vi.hoisted(() => ({ get: vi.fn(), active: vi.fn(), load: vi.fn(), forward: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("@/lib/api-route", () => ({
  apiGet: (options: unknown) => { mocks.get(options); return options; },
  apiHandlers: (...operations: unknown[]) => operations,
  apiError: (status: number, message: string) => Object.assign(new Error(message), { status }),
}));
vi.mock("@/lib/api-schemas/mobile-device.server", () => ({ deviceActor: () => Promise.resolve(null) }));
vi.mock("@/lib/api-schemas/mobile-access.server", () => ({ requireActiveAccount: mocks.active }));
vi.mock("@/lib/api-schemas/mobile-quiz.server", () => ({ loadQuizzes: mocks.load, forwardKoboRow: mocks.forward, takenKeys: vi.fn(), quizTraining: async () => null }));
import "@/routes/api/public/mobile/quizzes/$id";

const id = "22222222-2222-4222-8222-222222222222";
const attempt = { score: 8, total: 10, percentage: 80, completedAt: "2026-12-29T08:00:00Z" };
const pre = { id: "first-pre", assessment_type: "pre", raw: { _kobo_sent: false } };
const post = { id: "first-post", assessment_type: "post", raw: { _kobo_sent: true } };
const summary = { id, projectId: id, projectName: "Training project", title: "Training", description: null, kind: "kobo", questionCount: 0, test: "post_test", state: "open", passingScore: 70, timeLimitMinutes: null, note: null, pre: attempt, post: null };
type Detail = (context: { input: { id: string }; supabase: unknown; userId: string }) => Promise<unknown>;
const call = () => (mocks.get.mock.calls[0]?.[0] as { handler: Detail }).handler({ input: { id }, supabase: {}, userId: id });

describe("quiz delivery independently of the currently open test", () => {
  beforeEach(() => {
    mocks.active.mockResolvedValue({ name: "Amina Bello" });
    mocks.forward.mockReset();
    mocks.forward.mockImplementation((_config: unknown, row: typeof pre) => Promise.resolve({ kobo: row.raw._kobo_sent ? "sent" : "waiting", note: row.raw._kobo_sent ? null : "Submission limit reached." }));
    mocks.load.mockResolvedValue([{
      row: { id, passing_score: 70 }, summary, pre: attempt, post: null,
      kobo: { question_config: [], identity_fields: {} }, koboRows: [pre],
    }]);
  });

  it("retries a member's waiting pre-test after post-test opens without returning an old score as the open test", async () => {
    expect(await call()).toMatchObject({ state: "open", result: null, delivery: { pre_test: { kobo: "waiting", note: "Submission limit reached." }, post_test: null } });
    expect(mocks.forward).toHaveBeenCalledWith(expect.anything(), pre);
  });

  it("returns successful pre-test delivery even while an administrator is offered post-test", async () => {
    mocks.forward.mockResolvedValue({ kobo: "sent", note: null });
    expect(await call()).toMatchObject({ result: null, delivery: { pre_test: { kobo: "sent", note: null } } });
    expect(mocks.forward).toHaveBeenCalledTimes(1);
  });

  it("uses only the first row per test and preserves the existing shown-result delivery fields", async () => {
    mocks.load.mockResolvedValue([{
      row: { id, passing_score: 70 }, summary: { ...summary, state: "done", post: attempt }, pre: attempt, post: attempt,
      kobo: { question_config: [], identity_fields: {} }, koboRows: [pre, { ...pre, id: "duplicate-pre" }, post],
    }]);
    expect(await call()).toMatchObject({ result: { test: "post_test", kobo: "sent", koboNote: null }, delivery: { pre_test: { kobo: "waiting" }, post_test: { kobo: "sent" } } });
    expect(mocks.forward.mock.calls.map((args) => args[1].id)).toEqual(["first-pre", "first-post"]);
  });

  it("defaults delivery for older saved quiz details", () => {
    const parsed = QuizDetail.safeParse({ ...summary, questions: [], sections: [], participants: [], participant: null, result: null });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.delivery).toEqual({ pre_test: null, post_test: null });
  });
});