import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { LgaFindings, TrachomaSurvey } from "@/lib/isc/trachomaAnalysis";
import TrachomaCalibration from "./TrachomaCalibration";

const sv = (lga: string, year: number, tf: number, type = "impact", rounds: number | null = null): TrachomaSurvey => ({ state: "Yobe", lga, survey_year: year, survey_type: type, tf_prevalence: tf, tt_prevalence: null, mda_rounds_since: rounds });
const area = (lga: string, surveys: TrachomaSurvey[]) => ({ key: `yobe|${lga}`, state: "Yobe", lga, surveys }) as unknown as LgaFindings;

describe("TrachomaCalibration", () => {
  it("shows the fit to every recorded survey, keeps unknown rounds unknown and names where the projection is raised", async () => {
    const lgas = [
      area("Machina", [sv("Machina", 2017, 28.96), sv("Machina", 2022, 7.21), sv("Machina", 2025, 13.89)]),
      area("Bade", [sv("Bade", 2017, 10.84), sv("Bade", 2021, 4.1), sv("Bade", 2023, 3.41, "surveillance")]),
      area("Gujba", [sv("Gujba", 2017, 10.06), sv("Gujba", 2020, 4, "impact", 2)]),
      area("Yusufari", [sv("Yusufari", 2022, 10.55)]),
    ];
    const onSelect = vi.fn();
    render(<TrachomaCalibration lgas={lgas} selected={lgas[0]!} onSelect={onSelect} />);
    const status = await screen.findByRole("status", { name: "Result of the calibration" });
    expect(status).toHaveTextContent("The fitted model passes through every recorded TF survey");
    expect(status).toHaveTextContent("5 intervals between surveys in 3 LGAs were fitted");
    expect(status).toHaveTextContent("this agreement is obtained by construction");
    expect(status).toHaveTextContent("In 3 of 5 intervals the number of rounds delivered is unknown");
    expect(status).toHaveTextContent("In Machina, Gujba the level fitted to the latest interval is higher");
    expect(screen.getByText("1 LGA with one TF survey not yet calibrated")).toBeInTheDocument();
    expect(screen.getByText("5 of 5")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Model fitted to the recorded TF surveys in Machina/ })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Model TF against surveyed TF for every interval/ })).toBeInTheDocument();

    const table = screen.getByRole("table", { name: "Calibration by interval" });
    expect(within(table).getAllByText("Reproduced")).toHaveLength(5);
    expect(within(table).getAllByText(/Unknown; none applied/)).toHaveLength(3);
    expect(within(table).getByText("2 rounds recorded, applied at 80% uptake")).toBeInTheDocument();
    expect(within(table).getByText(/None; later survey is a surveillance survey/)).toBeInTheDocument();
    expect(within(table).getAllByText("Carried into the projection")).toHaveLength(2);
    fireEvent.click(within(table).getAllByText("Bade", { selector: "span" })[0]!.closest("tr")!);
    expect(onSelect).toHaveBeenCalledWith("yobe|Bade");
  });

  it("says when the selected LGA has too few surveys to fit", async () => {
    const lgas = [area("Bade", [sv("Bade", 2017, 10.84), sv("Bade", 2021, 4.1)]), area("Yusufari", [sv("Yusufari", 2022, 10.55)])];
    render(<TrachomaCalibration lgas={lgas} selected={lgas[1]!} onSelect={() => {}} />);
    expect(await screen.findByText(/Yusufari has fewer than two TF surveys/)).toBeInTheDocument();
  });

  it("explains what is needed when no area has two TF surveys", async () => {
    const lgas = [area("Bade", [sv("Bade", 2017, 10.84)])];
    render(<TrachomaCalibration lgas={lgas} selected={lgas[0]!} onSelect={() => {}} />);
    expect(await screen.findByText(/needs at least two TF surveys in the same LGA/)).toBeInTheDocument();
  });
});
