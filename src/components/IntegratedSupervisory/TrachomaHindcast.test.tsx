import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { LgaFindings, TrachomaSurvey } from "@/lib/isc/trachomaAnalysis";
import TrachomaHindcast from "./TrachomaHindcast";

const sv = (lga: string, year: number, tf: number, tt: number | null = null, type = "impact", rounds: number | null = null): TrachomaSurvey => ({ state: "Yobe", lga, survey_year: year, survey_type: type, tf_prevalence: tf, tt_prevalence: tt, mda_rounds_since: rounds });
const area = (lga: string, surveys: TrachomaSurvey[]) => ({ key: `yobe|${lga}`, state: "Yobe", lga, surveys }) as unknown as LgaFindings;

describe("TrachomaHindcast", () => {
  it("scores known histories, keeps unknown rounds unknown and names what the model cannot reproduce", async () => {
    const lgas = [
      area("Machina", [sv("Machina", 2017, 28.96, 1.97), sv("Machina", 2022, 7.21, 0.59), sv("Machina", 2025, 13.89, 0.53)]),
      area("Bade", [sv("Bade", 2017, 10.84), sv("Bade", 2021, 4.1), sv("Bade", 2023, 3.41, null, "surveillance")]),
      area("Gujba", [sv("Gujba", 2017, 10.06), sv("Gujba", 2020, 4, null, "impact", 2)]),
    ];
    const onSelect = vi.fn();
    render(<TrachomaHindcast lgas={lgas} selected={lgas[0]!} onSelect={onSelect} />);
    const status = await screen.findByRole("status", { name: "Result of the backward check" });
    expect(status).toHaveTextContent("TF: Not yet testable");
    expect(status).toHaveTextContent("2 past TF results could be predicted outright");
    expect(status).toHaveTextContent("For 3 intervals the number of rounds delivered is unknown. In 2 of them");
    expect(status).toHaveTextContent("It cannot reproduce Machina 2022–25, where TF rose between surveys.");
    expect(status).toHaveTextContent("TT:");
    expect(screen.getByRole("img", { name: /Replay of the model between TF surveys in Machina/ })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Mean absolute error of the model and of simple forecasts, with 95% confidence intervals" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Share of survey results inside the model's 50%, 80% and 95% prediction intervals, against the share expected" })).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Scores of the backward check" })).toHaveTextContent("previous trend continued");
    expect(screen.getByRole("table", { name: "Scores of the backward check" })).toHaveTextContent("average change seen in the other lgas");
    expect(screen.getByRole("table", { name: "Conditions under which the model reproduces a rise in TF" })).toHaveTextContent("Machina");
    const assumptions = screen.getByRole("table", { name: "Assumptions of the backward check" });
    expect(assumptions).toHaveTextContent("80% (60–95% in the intervals)");
    expect(assumptions).toHaveTextContent("Yearly, the last one six months before the later survey");
    const table = screen.getByRole("table", { name: "Backward check by interval" });
    expect(within(table).getAllByText("Unknown")).toHaveLength(3);
    expect(within(table).getByText("2 rounds recorded")).toBeInTheDocument();
    expect(within(table).getByText("Not reproduced")).toBeInTheDocument();
    fireEvent.click(within(table).getAllByText("Bade", { selector: "span" })[0]!.closest("tr")!);
    expect(onSelect).toHaveBeenCalledWith("yobe|Bade");
    fireEvent.click(screen.getByRole("button", { name: "Transmission fixed at the first survey" }));
    expect(within(table).queryByText("Not reproduced")).not.toBeInTheDocument();
  });

  it("explains what is needed when no area has two surveys", async () => {
    const lgas = [area("Bade", [sv("Bade", 2017, 10.84)])];
    render(<TrachomaHindcast lgas={lgas} selected={lgas[0]!} onSelect={() => {}} />);
    expect(await screen.findByText(/needs at least two surveys in the same LGA/)).toBeInTheDocument();
  });
});
