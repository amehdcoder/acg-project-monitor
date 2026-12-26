import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import ChecklistGpsQuality from "./ChecklistGpsQuality";
import { analyseChecklistGps, sharedCommunityPoints, type GpsInput } from "@/lib/isc/checklistGpsQuality";

vi.mock("./ChecklistMaps", () => ({ collector: () => ({ value: "Amina" }) }));
class TestWorker {
  static instances: TestWorker[] = [];
  onmessage: ((event: any) => void) | null = null;
  onerror: ((event: any) => void) | null = null;
  terminate = vi.fn();
  constructor() { TestWorker.instances.push(this); }
  postMessage(input: GpsInput[]) {
    queueMicrotask(() => this.onmessage?.({ data: { report: analyseChecklistGps(input, []), sharedPoints: sharedCommunityPoints(input) } }));
  }
}
beforeEach(() => { TestWorker.instances = []; vi.stubGlobal("Worker", TestWorker); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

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
  it("isolates worker startup failure and supports a retry", async () => {
    vi.stubGlobal("Worker", class { constructor() { throw new Error("Worker unavailable"); } });
    render(<ChecklistGpsQuality parents={[]} respondents={[]} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("GPS checks could not start");
    vi.stubGlobal("Worker", TestWorker);
    fireEvent.click(screen.getByRole("button", { name: "Retry GPS checks" }));
    await screen.findByRole("region", { name: "Communities sharing GPS" });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
  it("terminates old work and ignores late results after data changes", async () => {
    const oldParents = [{ _id: "old", GPS: "12 8" }];
    const { rerender, unmount } = render(<ChecklistGpsQuality parents={oldParents} respondents={[]} />);
    await screen.findByText("Records checked");
    const oldWorker = TestWorker.instances[0];
    rerender(<ChecklistGpsQuality parents={[]} respondents={[]} />);
    await screen.findByText("No distinct named communities share a captured GPS point.");
    act(() => oldWorker!.onmessage?.({ data: { error: "Stale failure" } }));
    expect(screen.queryByText("Stale failure")).not.toBeInTheDocument();
    expect(oldWorker!.terminate).toHaveBeenCalled();
    unmount();
    expect(TestWorker.instances[1]!.terminate).toHaveBeenCalled();
  });
});