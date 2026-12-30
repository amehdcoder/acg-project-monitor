import { describe, expect, test } from "bun:test";

import fixture from "./checklist.fixture.json";
import {
  addCopy,
  buildModel,
  choicesFor,
  fillLabel,
  GPS_NEEDED,
  instanceName,
  keyOf,
  type Answers,
  type Field,
  type KoboFormData,
  problemOf,
  problemsIn,
  pruneChoices,
  removeCopy,
  REQUIRED,
  reviewOf,
  screensOf,
  styled,
  unknownRules,
  valuesOf,
} from "./engine";

// The Integrated MDA Supervisory Checklist as KoboToolbox holds it, its place lists cut short.
const form = fixture as KoboFormData;
const model = buildModel(form);
const item = (name: string) => {
  const found = model.byName.get(name);
  if (!found) throw new Error(`no question ${name}`);
  return found;
};
const lga = form.lists["LGAs"]?.find((choice) => form.lists["Wards"]?.some((ward) => ward.filter?.["LGA"] === choice.name));
const ward = form.lists["Wards"]?.find((choice) => choice.filter?.["LGA"] === lga?.name);
const gps = { lat: 12.0, lng: 8.5, accuracy: 6 };
const keysOf = (answers: Answers) => screensOf(model, answers).map((screen) => (screen.kind === "fields" ? screen.fields.map((field) => field.key).join("+") : `${screen.kind}:${screen.key}`));
const fieldOf = (answers: Answers, key: string): Field => {
  for (const screen of screensOf(model, answers)) if (screen.kind === "fields") for (const field of screen.fields) if (field.key === key) return field;
  throw new Error(`${key} is not on a screen`);
};

describe("the checklist's screens, paged as KoboCollect pages them", () => {
  test("a field-list group is one screen; the form ends on the screen that saves it", () => {
    const screens = screensOf(model, {});
    const first = screens[0];
    expect(first?.kind === "fields" ? first.fields.map((field) => field.item.name) : []).toEqual(["State", "LGA", "Ward", "FLHF", "COMMUNITIES", "GPS"]);
    expect(first?.kind === "fields" ? first.crumbs : []).toEqual(["Geographic Location"]);
    expect(screens[screens.length - 1]?.kind).toBe("end");
    // Start, end, username and the like are never asked.
    expect(keysOf({}).join(" ")).not.toContain("username");
  });

  test("a question shows only when its rule holds", () => {
    expect(keysOf({}).join(" ")).not.toContain("Independent_Monitor_s_Name");
    expect(keysOf({ Designation: "Independent_Monitor" }).join(" ")).toContain("Designation+Independent_Monitor_s_Name");
    expect(keysOf({ Designation: "FMoH" }).join(" ")).toContain("Designation+Name_of_Supervisor");
  });

  test("a question whose rule reads a hidden answer reads it as empty", () => {
    const answers: Answers = { has_treatment_commenced: "yes", "#Respondent_Interview": 1, "Respondent_Interview[1]/Were_you_OFFERED_the_medicine_s": "Offered_all_required_1", "Respondent_Interview[1]/swallow": "Did_not_swallow_any_offered_1" };
    expect(keysOf(answers).join(" ")).toContain("Reason_respondent_DID_NOT_SWAL");
    // Not offered any: the swallow question goes, and the reason that hangs on it goes with it.
    expect(keysOf({ ...answers, "Respondent_Interview[1]/Were_you_OFFERED_the_medicine_s": "Not_offered_any_required_1" }).join(" ")).not.toContain("Reason_respondent_DID_NOT_SWAL");
  });

  test("respondents are added one at a time, and asked about only once treatment has started", () => {
    expect(keysOf({}).some((key) => key.startsWith("add:"))).toBe(false);
    let answers: Answers = { has_treatment_commenced: "yes" };
    expect(keysOf(answers)).toContain("add:+Respondent_Interview");
    answers = addCopy(answers, item("Respondent_Interview"), {});
    answers = addCopy(answers, item("Respondent_Interview"), {});
    const keys = keysOf(answers);
    expect(keys.filter((key) => key.includes("Respondent_Interview[1]/GPS_of_Household")).length).toBe(1);
    expect(keys.filter((key) => key.includes("Respondent_Interview[2]/GPS_of_Household")).length).toBe(1);
    // The question to add another comes after the last copy.
    expect(keys.indexOf("add:+Respondent_Interview")).toBeGreaterThan(keys.findIndex((key) => key.includes("Respondent_Interview[2]/")));
  });

  test("children are observed once each: as many screens as the household has children", () => {
    const base: Answers = { has_treatment_commenced: "yes", MDA_Campaign_Type: "trachoma", "#Respondent_Interview": 2, "Respondent_Interview[1]/Do_you_have_Children_1_9_Years": "yes", "Respondent_Interview[1]/How_many_Children_1_re_in_this_household": "3", "Respondent_Interview[2]/Do_you_have_Children_1_9_Years": "no" };
    const keys = keysOf(base);
    expect(keys.filter((key) => key.startsWith("Respondent_Interview[1]/group_kv4ey52[")).length).toBe(3);
    expect(keys.filter((key) => key.startsWith("Respondent_Interview[2]/group_kv4ey52[")).length).toBe(0);
    // Not a trachoma campaign: no facial cleanliness at all.
    expect(keysOf({ ...base, MDA_Campaign_Type: "schistosomiasis" }).join(" ")).not.toContain("group_kv4ey52");
  });

  test("removing a respondent takes its answers and moves the later ones up", () => {
    const answers: Answers = { "#Respondent_Interview": 3, "Respondent_Interview[1]/Name_of_Respondent": "A", "Respondent_Interview[2]/Name_of_Respondent": "B", "Respondent_Interview[3]/Name_of_Respondent": "C", "Respondent_Interview[3]/group_kv4ey52[2]/Child_clothes_are_clean": "yes", State: "Kano" };
    expect(removeCopy(answers, item("Respondent_Interview"), {}, 2)).toEqual({ "#Respondent_Interview": 2, "Respondent_Interview[1]/Name_of_Respondent": "A", "Respondent_Interview[2]/Name_of_Respondent": "C", "Respondent_Interview[2]/group_kv4ey52[2]/Child_clothes_are_clean": "yes", State: "Kano" });
  });
});

describe("choices", () => {
  test("an LGA list holds only the picked State's LGAs, and a Ward list only the picked LGA's", () => {
    expect(choicesFor(model, {}, item("LGA"), {})).toEqual([]);
    const offered = choicesFor(model, { State: "Kano" }, item("LGA"), {});
    expect(offered.length).toBeGreaterThan(0);
    expect(offered.every((choice) => choice.filter?.["State"] === "Kano")).toBe(true);
    expect(choicesFor(model, { State: "Kano", LGA: lga?.name }, item("Ward"), {}).map((choice) => choice.name)).toContain(ward?.name ?? "");
  });

  test("changing the State clears the LGA and Ward picked under the old one", () => {
    const answers: Answers = { State: "Jigawa", LGA: lga?.name, Ward: ward?.name, FLHF: "Kept" };
    expect(lga?.filter?.["State"]).toBe("Kano");
    expect(pruneChoices(model, answers, "State")).toEqual({ State: "Jigawa", FLHF: "Kept" });
    const same: Answers = { State: "Kano", LGA: lga?.name, Ward: ward?.name };
    expect(pruneChoices(model, same, "State")).toEqual(same);
  });
});

describe("what an answer must satisfy", () => {
  test("a required question says so in KoboCollect's words, and GPS must always be captured", () => {
    expect(problemOf(model, {}, fieldOf({}, "State"))).toBe(REQUIRED);
    expect(problemOf(model, {}, fieldOf({}, "GPS"))).toBe(GPS_NEEDED);
    expect(problemOf(model, { GPS: gps }, fieldOf({}, "GPS"))).toBeNull();
    const answers: Answers = { Are_there_trained_CDDs_Commun: "Yes", how_many_teachers_cdds_school_: "two" };
    expect(problemOf(model, answers, fieldOf(answers, "how_many_teachers_cdds_school_"))).toBe("Enter a whole number");
  });

  test("a rule written in the required column by mistake does not make the question required", () => {
    const answers: Answers = { State: "Kano", has_treatment_commenced: "yes", "#Respondent_Interview": 1 };
    expect(problemOf(model, answers, fieldOf(answers, "Respondent_Interview[1]/Do_you_have_children_below_5_Y"))).toBeNull();
  });

  test("every problem is found with the screen it is on, hidden questions left out", () => {
    const problems = problemsIn(model, {});
    expect(problems[0]).toEqual({ screen: 0, key: "State", problem: REQUIRED });
    expect(problems.some((problem) => problem.key.includes("Respondent_Interview"))).toBe(false);
    expect(unknownRules(form)).toEqual([]);
  });
});

describe("the record that is sent", () => {
  const answers: Answers = {
    State: "Kano", LGA: lga?.name, Ward: ward?.name, FLHF: "Clinic", COMMUNITIES: "Gari", GPS: gps,
    Designation: "FMoH", Name_of_Supervisor: "Amina", Independent_Monitor_s_Name: "monitor_1",
    has_treatment_commenced: "yes", MDA_Campaign_Type: "trachoma", Where_did_CDI_CDD_receive_stip: ["State/HANDS", "Other"], Did_CDI_CDD_receive_stipends: "Yes", Are_there_trained_CDDs_Commun: "Yes",
    Attach_photo_of_medicine_inventory: { id: "11111111-2222-4333-8444-555555555555" }, Is_Medicine_Inventory_Availabl: "yes",
    "#Respondent_Interview": 2,
    "Respondent_Interview[1]/Name_of_Respondent": "Musa", "Respondent_Interview[1]/Do_you_have_Children_1_9_Years": "yes", "Respondent_Interview[1]/How_many_Children_1_re_in_this_household": "1",
    "Respondent_Interview[1]/group_kv4ey52[1]/Child_clothes_are_clean": "yes", "Respondent_Interview[1]/group_kv4ey52[2]/Child_clothes_are_clean": "no",
    "Respondent_Interview[2]/Name_of_Respondent": "Hauwa",
  };
  const sent = valuesOf(model, answers, { start: "2026-12-30T08:00:00.000Z", end: "2026-12-30T08:20:00.000Z", today: "2026-12-30" });
  const at = (path: string) => sent.values.find((value) => value.path === path)?.value;

  test("answers sit under their groups and repeats, in KoboToolbox's own wording", () => {
    expect(at("start")).toBe("2026-12-30T08:00:00.000Z");
    expect(at("today")).toBe("2026-12-30");
    expect(at("group_cy5ao47/State")).toBe("Kano");
    expect(at("group_cy5ao47/GPS")).toBe("12 8.5 0 6");
    expect(at("teachers_cdd/cdi_welfare/Where_did_CDI_CDD_receive_stip")).toBe("State/HANDS Other");
    expect(at("Respondent_Interview[1]/medicine/Name_of_Respondent")).toBe("Musa");
    expect(at("Respondent_Interview[2]/medicine/Name_of_Respondent")).toBe("Hauwa");
    expect(at("Respondent_Interview[1]/group_kv4ey52[1]/Child_clothes_are_clean")).toBe("yes");
  });

  test("an answer to a question that no longer shows is left out, and so is who filled it in", () => {
    // A supervisor, so the monitor's name does not show; one child, so the second observation is gone.
    expect(at("basic_info/Independent_Monitor_s_Name")).toBeUndefined();
    expect(at("basic_info/Name_of_Supervisor")).toBe("Amina");
    expect(at("Respondent_Interview[1]/group_kv4ey52[2]/Child_clothes_are_clean")).toBeUndefined();
    expect(at("username")).toBeUndefined();
    expect(at("deviceid")).toBeUndefined();
  });

  test("a picture is named by its own id and listed to be stored first", () => {
    expect(at("location/Attach_photo_of_medicine_inventory")).toBe("picture:11111111-2222-4333-8444-555555555555");
    expect(sent.photos).toEqual([{ id: "11111111-2222-4333-8444-555555555555" }]);
  });

  test("the copy is named by the form's own rule, and read back in plain words", () => {
    expect(instanceName(model, answers)).toBe(`Gari-Clinic-${lga?.name}-Kano`);
    expect(instanceName(model, {})).toBeNull();
    const review = reviewOf(model, answers);
    expect(review[0]?.label).toBe("Geographic Location");
    expect(review[0]?.rows.find((row) => row.label.startsWith("State"))?.answer).toBe("Kano");
    expect(review.flatMap((section) => section.rows).find((row) => row.label === "Where did CDD receive stipends from?")?.answer).toContain(", ");
    expect(review.some((section) => section.label.startsWith("Respondent") && section.label.includes("> 2"))).toBe(true);
  });
});

describe("labels", () => {
  test("a label keeps the form's own colour and slant, without the tags", () => {
    expect(styled('<span style="color:green; font-style:italic;">Geographic Location</span>')).toEqual({ text: "Geographic Location", color: "green", italic: true, bold: false });
    expect(styled("**Observe**, don't just ask")).toEqual({ text: "Observe, don't just ask", color: null, italic: false, bold: true });
  });

  test("a label names the answer it refers to by its label", () => {
    expect(fillLabel(model, { Independent_Monitor_s_Name: "monitor_2" }, "Hello ${Independent_Monitor_s_Name}, before proceeding", {})).toBe("Hello Monitor 2, before proceeding");
    expect(keyOf(item("Child_clothes_are_clean"), { Respondent_Interview: 2, group_kv4ey52: 3 })).toBe("Respondent_Interview[2]/group_kv4ey52[3]/Child_clothes_are_clean");
  });
});
