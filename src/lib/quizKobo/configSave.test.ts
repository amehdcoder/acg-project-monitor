import { beforeEach, describe, expect, it, vi } from "vitest";
const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
import { saveQuizKoboConfig } from "./configSave";

describe("Kobo quiz configuration saving", () => {
  beforeEach(() => rpc.mockReset());
  it("saves imported questions and the reviewed answer key through the protected operation", async () => {
    rpc.mockResolvedValue({ data: "saved-id", error: null });
    const payload = { quiz_id: "quiz-id", question_config: [{ name: "q1", correct: ["yes"], points: 5 }] };
    await saveQuizKoboConfig(payload);
    expect(rpc).toHaveBeenCalledWith("save_quiz_kobo_config", { p_config: payload });
  });
  it("does not report success when permission is denied", async () => {
    const error = { code: "42501", message: "Not authorized to manage Kobo quizzes" };
    rpc.mockResolvedValue({ data: null, error });
    await expect(saveQuizKoboConfig({ quiz_id: "quiz-id" })).rejects.toEqual(error);
  });
  it("does not report success when no save is confirmed", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await expect(saveQuizKoboConfig({ quiz_id: "quiz-id" })).rejects.toThrow("not saved");
  });
});