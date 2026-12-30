import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toTrainingIndicators } from "@/lib/quizAssessments/trainingIndicator";
import TrainingIndicatorsPanel from "./TrainingIndicatorsPanel";

const load = vi.hoisted(() => vi.fn());
vi.mock("@/lib/quizAssessments/trainingData", () => ({ loadTrainingIndicators: load }));
vi.mock("@/integrations/supabase/client", () => {
  const channel = { on: () => channel, subscribe: () => channel };
  return { supabase: { channel: () => channel, removeChannel: async () => {} } };
});
afterEach(() => { cleanup(); load.mockReset(); });

const metrics = { measure: null, quiz_count: 1, participants: 12, pre_count: 12, post_count: 10, paired: 10, improved: 8, passed: 9, mean_pre: 50, mean_post: 78, mean_gain: 28, last_at: null };
const quizzes = [{ id: "q", title: "ToT assessment", open: null, published: true }];

describe("Training indicators on the records dashboard", () => {
  it("shows a number indicator against its target and a qualitative one in words", async () => {
    load.mockResolvedValue(toTrainingIndicators([
      { code: "A3", activity: { code: "A3", title: "Training of Trainers", indicator: "Change in participant knowledge", totalTarget: "15" }, result: "Result 2", metrics: { ...metrics, activity_code: "A3" }, quizzes },
      { code: "A9", activity: { code: "A9", title: "Mentoring of facility teams", indicator: "Teams apply person-centred care in practice", totalTarget: "" }, result: "Result 2", metrics: { ...metrics, activity_code: "A9" }, quizzes },
    ]));
    render(<TrainingIndicatorsPanel projectId="p" />);
    expect(await screen.findByText("Training of Trainers")).toBeInTheDocument();
    expect(screen.getByLabelText("8 people whose knowledge improved")).toBeInTheDocument();
    expect(screen.getByText(/Target 15/)).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: /Training of Trainers/ })).toHaveAttribute("aria-valuenow", "53");
    expect(screen.getByText("Narrative result so far")).toBeInTheDocument();
    expect(screen.getAllByRole("progressbar")).toHaveLength(1);
  });
  it("stays hidden for a project with no linked training", async () => {
    load.mockResolvedValue([]);
    const { container } = render(<TrainingIndicatorsPanel projectId="p" />);
    await vi.waitFor(() => expect(load).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
