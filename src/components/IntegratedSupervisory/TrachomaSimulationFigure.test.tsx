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
    render(<TrachomaSimulationFigure lga={l!} result={runTransmissionModel(l!)} />);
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
    render(<TrachomaSimulationFigure lga={l!} result={runTransmissionModel(l!)} />);
    expect(await screen.findByText(/the range of the modelled estimate/)).toBeInTheDocument();
  });
});

import TrachomaTransmissionModel from "./TrachomaTransmissionModel";

describe("transmission model cautions", () => {
  it("flags a projection that the LGA's own survey record contradicts", async () => {
    const rows = Array.from({ length: 40 }, (_, k) => ({ ...household(k), swallow: k ? "Swallowed" : "Did not swallow", fc_n: 0, fc_clean_face: 0, fc_face_known: 0, fc_flies_yes: 0, fc_flies_no: 0 }));
    const sv = (year: number, tf: number, rounds: number | null = null) => ({ state: "Yobe", lga: "Machina", survey_year: year, survey_type: "impact", tf_prevalence: tf, tt_prevalence: null, mda_rounds_since: rounds });
    const lgas = analyseTrachoma(rows, [sv(2017, 28.96), sv(2022, 7.21), sv(2025, 13.89, 1)], (_f, v) => String(v ?? ""), 2026).lgas;
    render(<TrachomaTransmissionModel lgas={lgas} selectedKey={lgas[0]!.key} onSelect={() => {}} submissions={1} latestSubmission={null} />);
    const note = await screen.findByRole("note", { name: "Cautions for this projection" });
    expect(note).toHaveTextContent("Surveyed TF rose from 7.2% in 2022 to 13.9% in 2025");
    expect(note).toHaveTextContent("The two forecasts disagree");
    expect(note).toHaveTextContent("No child face observations");
  });
});

describe("transmission model structure", () => {
  it("shows every state and checklist input in the diagram, keeps starting shares in a table and lists the equations", () => {
    const l = findings(13.9);
    render(<TrachomaTransmissionModel lgas={[l!]} selectedKey={l!.key} onSelect={() => {}} submissions={1} latestSubmission={null} />);
    const diagram = screen.getByRole("img", { name: /Flow diagram of the transmission model/ });
    for (const label of ["Susceptible", "Infected, incubating", "Infected with TF", "TF after clearance", "Facial cleanliness", "Flies and sanitation", "Water supply"]) expect(diagram).toHaveTextContent(label);
    expect(diagram).toHaveTextContent(/clean faces p = 50%/);
    expect(diagram).toHaveTextContent(/flies on faces f = 50%/);
    expect(diagram).toHaveTextContent(/open defecation o = 100%/);
    expect(diagram).toHaveTextContent(/unimproved water w = 0%/);
    expect(diagram).toHaveTextContent(/uptake c = 75%/);
    const r = runTransmissionModel(l!);
    const share = `${(r.calibration.state.s * 100).toFixed(1)}%`;
    expect(diagram).not.toHaveTextContent(share);
    const table = screen.getByRole("table", { name: /Starting state of the model for Machina/ });
    expect(table).toHaveTextContent(share);
    expect(table).toHaveTextContent("13.9%");
    const equations = screen.getByRole("group", { name: /Governing equations/ });
    expect(equations).toHaveTextContent("(10)");
    expect(equations).not.toHaveTextContent("(11)");
  });
});
