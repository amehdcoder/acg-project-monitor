import { describe, expect, it } from "vitest";
import {
  checklistLocationAuditPopup,
  checklistLocationAuditTooltip,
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

  it("shows reported and GPS-derived geography, staff and a qualified verdict without unsafe HTML", () => {
    const audit = {
      id: "audit-1", sourceRecordId: "source-uuid-1", lat: 12.25, lng: 9.25, accuracy: 12,
      reportedState: "Kano", reportedLga: "Dala", reportedWard: "Gwammaja", reportedCommunity: "<Kofar>",
      actualState: "Jigawa", actualLga: "Dutse", actualWard: "Chamo", actualCommunity: "Nearest Town",
      monitor: "Amina <Bello>", supervisor: "Joseph Ameh", designation: "Independent Monitor",
      nearestSettlementM: 240, distanceToReportedStateM: 90000, teamChecked: 8, teamOutsideState: 3,
      teamCaptureSpots: 8, teamOutsideCaptureSpots: 3, reportedStateResolved: true,
      actualAdminResolved: true, accuracyPlausible: false, coordinateSwapPlausible: false,
      uncertaintyClearanceM: 89888, evidenceCompleteness: "complete" as const, decisionLevel: "priority" as const,
      evidenceBasis: "GPS resolves to Jigawa, not Kano, beyond recorded uncertainty.",
      recommendedAction: "Verify the original GPS, assignment and attendance with the named staff.",
      teamPattern: "unusual-repetition" as const, teamPatternLabel: "Unusual repeated team pattern",
      teamPatternExplanation: "Three distinct capture spots support team-level verification, not a personnel conclusion.",
      pValue: 0.005, verdict: "location-discrepancy-investigate" as const,
      verdictLabel: "Clear polygon mismatch — verify",
      explanation: "GPS resolves to Jigawa, not Kano, beyond recorded uncertainty.",
      submitted: "2026-12-14",
    };
    const tooltip = checklistLocationAuditTooltip(audit);
    const popup = checklistLocationAuditPopup(audit);
    expect(tooltip).toContain("Amina &lt;Bello&gt;");
    expect(tooltip).toContain("Kano");
    expect(tooltip).toContain("Jigawa");
    expect(tooltip).toContain("&lt;Kofar&gt;");
    expect(popup).toContain("Joseph Ameh");
    expect(popup).toContain("Chamo");
    expect(popup).toContain("12.250000, 9.250000");
    expect(popup).toContain("audit-1");
    expect(popup).toContain("source-uuid-1");
    expect(popup).toContain("2026-12-14");
    expect(popup).toContain("3 of 8");
    expect(popup).toContain("GPS alone does not establish device integrity, attendance, evasion or dishonesty");
    expect(popup).not.toContain("<Kofar>");
  });
});
