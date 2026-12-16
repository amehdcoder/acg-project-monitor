import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { analyseTrachoma } from "@/lib/isc/trachomaAnalysis";
import { runTransmissionModel } from "@/lib/isc/trachomaTransmissionModel";
import TrachomaSimulationFigure from "./TrachomaSimulationFigure";

const household = (k: number) => ({
  MDA_Campaign_Type: "trachoma", State: "Yobe", LGA: "Machina", swallow: k % 4 ? "Swallowed" : "Did not swallow", Were_you_OFFERED_the_medicine_s: "Offered",
  fc_n: 2, fc_clean_face: 1, fc_face_known: 2, fc_flies_yes: 1, fc_flies_no: 1,
  What_type_of_Laterin_our_school_household: "Bush", What_water_source_i_your_class_household: "Borehole",
});
const findings = (tf: number | null) => analyseTrachoma(
  Array.from({ length: 12 }, (_, k) => household(k)),
  tf == null ? [] : [{ state: "Yobe", lga: "Machina", survey_year: 2025, survey_type: "impact", tf_prevalence: tf, tt_prevalence: null }],
  (_f, v) => String(v ?? ""), 2026,
).lgas[0];

describe("TrachomaSimulationFigure", () => {
  it("draws the four panels and states the result at the impact survey", async () => {
    const l = findings(13.9);
    render(<TrachomaSimulationFigure lga={l} result={runTransmissionModel(l)} />);
    expect(screen.getByText("Running the simulation…")).toBeInTheDocument();
    expect(await screen.findByRole("img", { name: /Range of simulated TF in Machina from 160 runs/ })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /TF at the impact survey in Machina by uptake/ })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Share of children in Machina/ })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Share of simulated runs in Machina with TF below 5%/ })).toBeInTheDocument();
    expect(screen.getByText(/Simulated course of TF in Machina, Yobe/)).toBeInTheDocument();
    expect(document.querySelectorAll("svg rect title").length).toBe(13 * 11);
  });

  it("still draws when no TF survey is recorded", async () => {
    const l = findings(null);
    render(<TrachomaSimulationFigure lga={l} result={runTransmissionModel(l)} />);
    expect(await screen.findByText(/the range of the modelled estimate/)).toBeInTheDocument();
  });
});
