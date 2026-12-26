import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import ChecklistDuplicateCommunities, { buildCommunityVisits } from "./ChecklistDuplicateCommunities";
import { analyseDuplicateCommunities, type CommunityVisit } from "@/lib/isc/duplicateCommunities";
class TestWorker {
  static instances: TestWorker[] = []; onmessage: ((e: any) => void) | null = null; onerror: ((e: any) => void) | null = null;
  terminate = vi.fn(); constructor() { TestWorker.instances.push(this); }
  postMessage(input: CommunityVisit[]) { queueMicrotask(() => this.onmessage?.({ data: { report: analyseDuplicateCommunities(input) } })); }
}
beforeEach(() => { TestWorker.instances = []; vi.stubGlobal("Worker", TestWorker); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const visit = (id: string, patch = {}) => ({ _id: id, COMMUNITIES: "Gwammaja", FLHF: "Gwammaja PHC", State: "Kano", LGA: "Dala", Ward: "Gwammaja", Designation: "Independent_Monitor", Independent_Monitor_s_Name: "Amina", GPS: "12 8", ...patch });
describe("duplicate community panel", () => {
  it("uses only repeated Independent Monitor parent checklists, never other designations or household GPS", async () => {
    const parents = [
      visit("a"), visit("b", { Independent_Monitor_s_Name: "Joseph", GPS: "12.01 8" }),
      visit("other-1", { Designation: "State_Monitor", COMMUNITIES: "Other Designation", Independent_Monitor_s_Name: "State Monitor" }),
      visit("other-2", { Designation: "State_Monitor", COMMUNITIES: "Other Designation", Independent_Monitor_s_Name: "State Monitor" }),
      visit("household-1", { COMMUNITIES: "Household Only", parent_id: "a", respondent_index: 1, GPS_of_Household: "13 9" }),
      visit("household-2", { COMMUNITIES: "Household Only", parent_id: "b", respondent_index: 1, GPS_of_Household: "13.01 9" }),
      visit("single", { COMMUNITIES: "Once Only" }),
    ];
    expect(buildCommunityVisits(parents).map((v) => v.id)).toEqual(["a", "b", "single"]);
    render(<ChecklistDuplicateCommunities parents={parents} />);
    await screen.findByRole("button", { name: "Visits & distances" });
    const table = screen.getByRole("table");
    expect(table.textContent).toContain("2 checklist submissions");
    expect(table.textContent).toContain("Amina");
    expect(table.textContent).toContain("Joseph");
    expect(table.textContent).not.toContain("Other Designation");
    expect(table.textContent).not.toContain("Household Only");
    expect(table.textContent).not.toContain("Once Only");
  });
  it("opens original spellings, monitors and all pairwise distances and filters", async () => {
    render(<ChecklistDuplicateCommunities parents={[visit("a"), visit("b", { COMMUNITIES: "Gwammajah", FLHF: "Gwammajah PHC", Independent_Monitor_s_Name: "Joseph", GPS: "12.01 8" }), visit("c", { GPS: "" })]} />);
    await screen.findByRole("button", { name: "Visits & distances" });
    fireEvent.click(screen.getByRole("button", { name: "Visits & distances" }));
    const detail = screen.getByRole("region", { name: "Community match details" });
    expect(within(detail).getByText("3 checklist pairs")).toBeInTheDocument();
    expect(within(detail).getAllByText("Different monitors").length).toBeGreaterThan(0);
    expect(within(detail).getAllByText("Not calculable · GPS missing")).toHaveLength(2);
    expect(within(detail).getByText("1.11 km")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Search duplicate communities" }), { target: { value: "Joseph" } });
    expect(screen.getByRole("button", { name: "Visits & distances" })).toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "Community match filter" }), { target: { value: "same" } });
    expect(screen.getByText("No matched communities fit this search.")).toBeInTheDocument();
  });
  it("never treats a designation as a monitor name", async () => {
    render(<ChecklistDuplicateCommunities parents={[visit("a", { Independent_Monitor_s_Name: "" }), visit("b")]} />);
    await screen.findByRole("button", { name: "Visits & distances" });
    expect(screen.getByRole("table").textContent).toContain("Monitor evidence incomplete");
  });
  it("isolates startup failures and supports retry", async () => {
    vi.stubGlobal("Worker", class { constructor() { throw Error("failed"); } });
    render(<ChecklistDuplicateCommunities parents={[]} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("could not start");
    vi.stubGlobal("Worker", TestWorker); fireEvent.click(screen.getByRole("button", { name: "Retry community review" }));
    await screen.findByText("No repeated Independent Monitor checklist communities found within a complete ward and FLHF scope.");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
  it("cancels stale workers on data changes and unmount", async () => {
    const { rerender, unmount } = render(<ChecklistDuplicateCommunities parents={[visit("a"), visit("b")]} />);
    await screen.findByRole("button", { name: "Visits & distances" }); const old = TestWorker.instances[0];
    rerender(<ChecklistDuplicateCommunities parents={[]} />);
    await screen.findByText("No repeated Independent Monitor checklist communities found within a complete ward and FLHF scope.");
    act(() => old!.onmessage?.({ data: { error: "Stale" } })); expect(screen.queryByText("Stale")).not.toBeInTheDocument();
    expect(old!.terminate).toHaveBeenCalled(); unmount(); expect(TestWorker.instances[1]!.terminate).toHaveBeenCalled();
  });
});
