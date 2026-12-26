import { describe, expect, it } from "vitest";
import { mapPoints } from "./mlHubAnalytics";

const respondent = (patch = {}) => ({
  _uuid: "respondent-uuid-1", parent_uuid: "parent-1", respondent_index: 1,
  GPS_of_Household: "12.002 8.516 0 18",
  State: "Kano", LGA: "Dala", Ward: "Gwammaja", FLHF: "Gwammaja PHC", COMMUNITIES: "Gwammaja",
  Designation: "Independent_Monitor", Independent_Monitor_s_Name: "Amina Bello", Name_of_Supervisor: "Joseph Ameh",
  MDA_Campaign_Type: "Trachoma", _submission_time: "2026-12-13T06:30:00Z",
  Were_you_OFFERED_the_medicine_s: "Not_offered_any_required_1",
  ...patch,
});

describe("household treatment map source points", () => {
  it("retains explicit no-offer evidence and field-team identities for every priority popup", () => {
    const [point] = mapPoints([respondent()]);
    expect(point!.notOffered).toBe(true);
    expect(point).toMatchObject({
      monitor: "Amina Bello", supervisor: "Joseph Ameh", flhf: "Gwammaja PHC",
      ward: "Gwammaja", lga: "Dala", state: "Kano", accuracy: 18, sourceId: "respondent-uuid-1",
    });
  });

  it("does not promote an unanswered offer question to a Not offered priority point", () => {
    const [point] = mapPoints([respondent({ Were_you_OFFERED_the_medicine_s: "" })]);
    expect(point!.notOffered).toBe(false);
  });
});
