import { beforeAll, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

beforeAll(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
import TrachomaJointRiskSimulation from "./TrachomaJointRiskSimulation";
import type { Association, RiskHousehold } from "@/lib/isc/trachomaAnalysis";

const factor = (id: string, bit: number, pr: number, paf: number): Association => ({
  id, bit, factor: id, exposedPct: 50, prevalenceRatio: pr, low: pr * 0.8, high: pr * 1.2, paf, households: 4,
});
const factors = [factor("Unimproved water", 1, 2, 40), factor("Open defecation", 2, 3, 50)];
const rows: RiskHousehold[] = [
  { mask: 0, knownMask: 3, children: 100, unclean: 20 },
  { mask: 1, knownMask: 3, children: 100, unclean: 20 },
  { mask: 2, knownMask: 3, children: 100, unclean: 20 },
  { mask: 3, knownMask: 3, children: 100, unclean: 20 },
];

describe("combined risk-factor simulation", () => {
  it("starts with two risk factors and updates when one is removed", () => {
    render(<TrachomaJointRiskSimulation associations={factors} riskHouseholds={rows} />);
    expect(screen.getByRole("heading", { name: /Combined risk-factor intervention simulation/ })).toBeInTheDocument();
    expect(screen.getByTestId("joint-pr")).toHaveTextContent("6.00");
    expect(screen.getByTestId("joint-paf")).toHaveTextContent("66.7%");
    expect(screen.getByTestId("joint-projected")).toHaveTextContent("6.7%");
    fireEvent.click(screen.getByRole("checkbox", { name: "Address Open defecation" }));
    expect(screen.getByTestId("joint-pr")).toHaveTextContent("2.00");
    expect(screen.getByText(/Select at least one more risk factor/)).toBeInTheDocument();
  });

  it("explains when there is not enough evidence for a joint scenario", () => {
    render(<TrachomaJointRiskSimulation associations={[]} riskHouseholds={[]} />);
    expect(screen.getByText(/needs at least two risk factors/)).toBeInTheDocument();
  });
});
