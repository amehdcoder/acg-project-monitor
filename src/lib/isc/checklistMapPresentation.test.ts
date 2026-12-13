import { describe, expect, it } from "vitest";
import {
  checklistMapPopup,
  checklistPeople,
  checklistRowDetails,
  explicitNotOffered,
  statusAttention,
} from "./checklistMapPresentation";

describe("Checklist map presentation", () => {
  it("keeps Not Started and Halted communities in the priority layer", () => {
    expect(statusAttention("Not Started")).toBe("not-started");
    expect(statusAttention("MDA halted temporarily")).toBe("halted");
    expect(statusAttention("Ongoing")).toBeUndefined();
    expect(statusAttention("Completed")).toBeUndefined();
  });

  it("prioritizes explicit Not offered answers without treating missing evidence as a gap", () => {
    expect(explicitNotOffered("Not_offered_any_required_1", "Not offered any required")).toBe(true);
    expect(explicitNotOffered("no", "No")).toBe(true);
    expect(explicitNotOffered("Offered_all_required_1", "Offered all required")).toBe(false);
    expect(explicitNotOffered("", "")).toBe(false);
  });

  it("captures both Independent Monitor and Supervisor names with other useful field details", () => {
    const row = {
      State: "Kano", LGA: "Dala", Ward: "Gwammaja", FLHF: "Gwammaja PHC",
      Designation: "Independent_Monitor", Independent_Monitor_s_Name: "Amina Bello",
      Name_of_Supervisor: "Joseph Ameh", _submission_time: "2026-12-13T06:30:00Z",
    };
    expect(checklistPeople(row)).toMatchObject({ monitor: "Amina Bello", supervisor: "Joseph Ameh" });
    const details = checklistRowDetails(row);
    expect(details).toContainEqual({ label: "Independent Monitor", value: "Amina Bello" });
    expect(details).toContainEqual({ label: "Supervisor", value: "Joseph Ameh" });
    expect(details).toContainEqual({ label: "Submitted", value: "2026-12-13" });
    const popup = checklistMapPopup({ title: "Gwammaja", status: "Halted", attention: "halted", details });
    expect(popup).toContain("Amina Bello");
    expect(popup).toContain("Joseph Ameh");
    expect(popup).toContain("Gwammaja PHC");
    expect(popup).toContain("checklist-popup-halted");
  });

  it("escapes names and place labels before placing them in map HTML", () => {
    const popup = checklistMapPopup({
      title: "<img src=x onerror=alert(1)>",
      status: "Not offered",
      attention: "not-offered",
      details: [{ label: "Supervisor", value: "<script>alert(1)</script>" }],
    });
    expect(popup).not.toContain("<script>");
    expect(popup).not.toContain("<img");
    expect(popup).toContain("&lt;script&gt;");
  });
});
