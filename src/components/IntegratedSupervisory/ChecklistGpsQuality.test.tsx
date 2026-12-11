import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import ChecklistGpsQuality from "./ChecklistGpsQuality";

vi.mock("./ChecklistMaps", () => ({ collector: () => ({ value: "Amina" }) }));
vi.mock("@/lib/microplanning/nigeriaAdminBoundaries", () => ({
  loadNigeriaAdminBoundaries: async () => ({ lgas: { features: [] } }),
}));

describe("shared community GPS register", () => {
  it("opens the complete community list and keeps its partners visible when searching", async () => {
    const visit = (id: string, name: string) => ({ _id: id, COMMUNITIES: name, State: "Kano", LGA: "Dala", Ward: "Gwammaja", GPS: "12.2 8.2" });
    render(<ChecklistGpsQuality parents={[visit("a", "Kofar"), visit("b", "Kofar"), visit("c", "Sabon")]} respondents={[]} />);
    const section = await screen.findByRole("region", { name: "Communities sharing GPS" });
    expect(within(section).getByText("1 shared location")).toBeInTheDocument();
    expect(within(section).getByText("2 distinct communities")).toBeInTheDocument();
    const summary = within(section).getByText(/View communities/).closest("summary")!;
    fireEvent.click(summary);
    expect(summary.parentElement).toHaveAttribute("open");
    expect(within(section).getByText("2 visits")).toBeVisible();
    expect(within(section).getByText("1 visit")).toBeVisible();
    fireEvent.change(screen.getByRole("textbox", { name: "Search GPS issues" }), { target: { value: "Sabon" } });
    expect(within(section).getByText("Kofar")).toBeVisible();
    fireEvent.change(screen.getByRole("textbox", { name: "Search GPS issues" }), { target: { value: "No such community" } });
    expect(within(section).getByText("No shared locations match your search.")).toBeInTheDocument();
  });
});