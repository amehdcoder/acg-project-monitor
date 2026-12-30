// The purpose-built forms drawn on the phone as their web fillers: the figures the phone works out must be the web's
// own, and nothing the design names may be missing from the form.
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { measure } from "../../expo/lib/forms/design";
import { numbered, withRepeats } from "../../expo/lib/forms/repeats";
import { BMZ_BANDS, BMZ_COMPLIANCE, EYE_WG_MAX, SEECLEAR_EQUIPMENT } from "@/lib/api-schemas/mobile-special-design";
import { toMobileQuestion } from "@/lib/api-schemas/mobile";
import { EYE_WG_SLOTS, NO_CHOICES, SPECIAL_CODES, specialDesign, specialGroups, specialTheme } from "@/lib/api-schemas/mobile-special";
import { AVAIL_OPTIONS, computeCompliance, readinessBand, REFRESHER_OPTIONS } from "@/lib/bmz/definition";
import { EQUIP_STATUS_META, EQUIPMENT_ITEMS, GENERAL_QUESTIONS, scoreEquipment, scoreYesNo, type EquipStatus } from "@/lib/seeclear/definition";

const facilities = [{ id: "f1", name: "PHC", state: "Jigawa", lga: "Dutse" }];
const groupsOf = (code: string) => specialGroups(code, { ...NO_CHOICES, facilities, lgas: ["Dutse"] });
const phonePictures = readFileSync("expo/components/form/design.tsx", "utf8");

describe("every purpose-built form has its web look", () => {
  for (const code of SPECIAL_CODES) {
    it(`${code}: steps, sections, tables and pictures all exist`, () => {
      const groups = groupsOf(code);
      const design = specialDesign(code, groups);
      expect(design, "a design").not.toBeNull();
      if (!design) return;
      const ids = groups.map((group) => group.id);
      expect(new Set(ids).size, "section ids are unique").toBe(ids.length);
      const placed = design.steps.flatMap((step) => step.groups);
      // Every section is shown in exactly one step, and no step names a section the form does not have.
      expect([...placed].sort()).toEqual([...ids].sort());
      const questions = new Map(groups.flatMap((group) => group.questions).map((question) => [question.id, question]));
      for (const question of questions.values()) {
        for (const row of question.widget?.rows ?? []) {
          expect(row.cells.length, `${question.id} row ${row.label}`).toBe(question.widget?.columns?.length);
          for (const cell of row.cells) expect(questions.get(cell)?.appearance, `box ${cell}`).toBe("cell");
        }
        const measures = [question.widget?.measure, ...(question.widget?.items ?? []).map((item) => item.measure)].filter((item) => !!item);
        for (const item of measures) for (const id of [...(item.ids ?? []), ...(item.over ?? []), ...(item.terms ?? []).map((term) => term.id)]) expect(questions.has(id), `${question.id} reads ${id}`).toBe(true);
      }
      for (const group of groups) for (const term of group.design?.score?.terms ?? []) expect(questions.has(term.id), `${group.id} scores ${term.id}`).toBe(true);
      // The pictures a design names are carried by the phone app.
      for (const name of [design.header.image, design.header.leftLogo, design.header.rightLogo, design.watermark]) if (name) expect(phonePictures).toContain(`  ${name}: require(`);
      // The submitted screen sums the form up from answers and figures the form has.
      expect(design.done?.title, "a submitted screen").toBeTruthy();
      expect((design.done?.facts ?? []).some((id) => questions.has(id)), "a fact the form asks").toBe(true);
      for (const item of design.done?.items ?? []) for (const id of [...(item.measure.ids ?? []), ...(item.measure.over ?? []), ...(item.measure.terms ?? []).map((term) => term.id)]) expect(questions.has(id), `submitted screen reads ${id}`).toBe(true);
      // One look, as on the web, whatever the phone is set to.
      const theme = specialTheme(code);
      expect(theme?.light).toEqual(theme?.dark);
    });
  }

  it("short choices are the web's buttons and long lists stay lists", () => {
    const bmz = groupsOf("bmz").flatMap((group) => group.questions);
    expect(bmz.find((question) => question.id === "trained_eye_care")).toMatchObject({ appearance: "buttons", columns: 2 });
    expect(bmz.find((question) => question.id === "trained_eye_care")?.options?.map((option) => option.tone)).toEqual(["#16a34a", "#dc2626"]);
    expect(bmz.find((question) => question.id === "bmz_lga")?.appearance ?? null).toBeNull();
    const school = specialGroups("bloomberg").flatMap((group) => group.questions).find((question) => question.id === "school_lga");
    expect(school?.appearance ?? null).toBeNull();
  });
});

describe("figures shown on the phone are the web's own", () => {
  it("BMZ compliance index and its band, for every combination of answers", () => {
    const yesNo = ["yes", "no", ""];
    const picks = [[], ["a"], ["a", "b"], ["a", "b", "c"], ["a", "b", "c", "d"]];
    let checked = 0;
    for (const trained of yesNo)
      for (const refresher of ["", ...REFRESHER_OPTIONS.map((option) => option.value)])
        for (const activities of picks)
          for (const kits of ["", ...AVAIL_OPTIONS.map((option) => option.value)])
            for (const poster of ["", ...AVAIL_OPTIONS.map((option) => option.value)])
              for (const register of yesNo)
                for (const referrals of yesNo) {
                  const web = computeCompliance({
                    trainedEyeCare: trained === "" ? null : trained === "yes",
                    refresherStatus: refresher,
                    activitiesCount: activities.length,
                    screeningKits: kits,
                    eyePoster: poster,
                    registerUpdated: register === "" ? null : register === "yes",
                    referralsEvidence: referrals === "" ? null : referrals === "yes",
                  });
                  const phone = measure(BMZ_COMPLIANCE, { trained_eye_care: trained, refresher_status: refresher, activities, screening_kits: kits, eye_poster: poster, register_updated: register, referrals_evidence: referrals }).value;
                  if (phone !== web) throw new Error(`compliance differs: web ${web}, phone ${phone}`);
                  checked++;
                }
    expect(checked).toBeGreaterThan(5000);
    for (const pct of [0, 39, 40, 59, 60, 79, 80, 100]) {
      const band = [...BMZ_BANDS].reverse().find((item) => pct >= item.from);
      expect(band).toMatchObject(readinessBand(pct));
    }
  });

  it("See Clear section scores", () => {
    const general = groupsOf("seeclear").find((group) => group.id === "general")?.design?.score;
    expect(general).toBeTruthy();
    const answers = Object.fromEntries(GENERAL_QUESTIONS.map((item, at) => [item.key, at % 3 === 0 ? "yes" : at % 3 === 1 ? "no" : ""])) as Record<string, "yes" | "no" | "">;
    const phoneAnswers = Object.fromEntries(Object.entries(answers).map(([key, value]) => [`gen_${key}`, value]));
    expect(measure(general!, phoneAnswers)).toMatchObject(scoreYesNo(GENERAL_QUESTIONS, answers));

    const statuses = Object.keys(EQUIP_STATUS_META) as EquipStatus[];
    const equipment = Object.fromEntries(EQUIPMENT_ITEMS.flatMap((item, at) => (at % 5 === 4 ? [] : [[item.key, statuses[at % statuses.length]!]]))) as Record<string, EquipStatus>;
    const onPhone = Object.fromEntries(Object.entries(equipment).map(([key, value]) => [`eq_${key}`, value]));
    expect(measure(SEECLEAR_EQUIPMENT, onPhone)).toMatchObject(scoreEquipment(equipment));
  });

  it("SARMAAN awareness rates count Yes among the caregivers answered", () => {
    const summary = groupsOf("sarmaan").flatMap((group) => group.questions).find((question) => question.id === "awareness_summary");
    const rate = summary?.widget?.items?.[0]?.measure;
    expect(rate).toBeTruthy();
    expect(measure(rate!, { aw_1_heard: "Yes", aw_2_heard: "No", aw_3_heard: "Yes", aw_4_heard: "Yes" }).value).toBe(75);
  });

  it("Bloomberg totals add every class, boys and girls", () => {
    const totals = specialGroups("bloomberg").flatMap((group) => group.questions).find((question) => question.id === "enrolment_totals");
    const [male, female, all] = totals?.widget?.items ?? [];
    const answers = { p1_male: "10", p1_female: "12", ss3_male: "4", ss3_female: "1" };
    expect([male, female, all].map((item) => measure(item!.measure, answers).value)).toEqual([14, 13, 27]);
  });
});

describe("Eye Health daily report: facility and outreach", () => {
  const groups = groupsOf("eye_daily");
  const design = specialDesign("eye_daily", groups);
  const arms = design?.arms;
  const side = (key: string) => arms?.sides.find((item) => item.key === key);

  it("the switch names its own section, question and the community asked with it", () => {
    const section = groups.find((group) => group.id === arms?.group);
    expect(section?.questions.map((question) => question.id)).toEqual([arms?.question, arms?.detail]);
    expect(section?.questions[1]).toMatchObject({ required: true, relevant: "${outreach} = 'yes'" });
  });

  it("every outreach section mirrors a facility one, and no section is in both sets", () => {
    const facility = side("facility")?.groups ?? [];
    const outreach = side("outreach")?.groups ?? [];
    expect(facility.length).toBeGreaterThan(5);
    expect(outreach).toEqual(facility.map((id) => `out_${id}`));
    expect(facility.filter((id) => outreach.includes(id))).toEqual([]);
    for (const id of [...facility, ...outreach]) expect(groups.some((group) => group.id === id), id).toBe(true);
    // Persons with disability are asked once for the whole day, in neither set.
    expect([...facility, ...outreach]).not.toContain("pwd");
  });

  it("the two sets never share a box, and each counts its own entries", () => {
    const boxes = (ids: string[]) => groups.filter((group) => ids.includes(group.id)).flatMap((group) => group.questions.filter((question) => question.appearance === "cell").map((question) => question.id));
    const facility = boxes(side("facility")?.groups ?? []);
    const outreach = boxes(side("outreach")?.groups ?? []);
    expect(outreach.sort()).toEqual(facility.map((id) => `out_${id}`).sort());
    expect(facility.filter((id) => outreach.includes(id))).toEqual([]);
    const lens = facility.find((id) => id.startsWith("lenses_")) ?? "";
    const answers = { consult_a40_m: "3", out_consult_a40_m: "7", out_surgery_cataract_a40_f: "2", [lens]: "5" };
    const known = new Set([...facility, ...outreach]);
    for (const id of Object.keys(answers)) expect(known.has(id), id).toBe(true);
    // Lenses prescribed are not counted as entries, as on the web.
    expect(measure(side("facility")!.count!, answers).value).toBe(3);
    expect(measure(side("outreach")!.count!, answers).value).toBe(9);
  });
});

describe("the daily report's screened patients have no fixed number", () => {
  const groups = groupsOf("eye_daily");
  const design = specialDesign("eye_daily", groups)!;
  const repeat = design.repeats![0]!;

  it("repeats the patient section exactly as the form's own, look included", () => {
    expect(repeat).toMatchObject({ count: "wg_count", slots: EYE_WG_SLOTS, max: EYE_WG_MAX });
    for (const n of [1, 2, EYE_WG_SLOTS]) expect(numbered(repeat.template, n)).toEqual(groups.find((group) => group.id === `wg_p${n}`));
    expect(JSON.stringify(repeat.template)).not.toMatch(/wg1_|wg_p1|Patient 1\b/);
    const count = groups.flatMap((group) => group.questions).find((question) => question.id === "wg_count")!;
    expect(count).toMatchObject({ type: "number", wholeNumber: true, min: 1, max: EYE_WG_MAX, required: true });
  });

  it("gives the phone a section for every patient entered, on the patients step", () => {
    const grown = withRepeats(groups as never, design as never, { wg_screen: "yes", wg_count: "37" });
    const ids = (grown.groups as { id: string }[]).map((group) => group.id);
    expect(ids.filter((id) => /^wg_p\d+$/.test(id))).toEqual(Array.from({ length: 37 }, (_, at) => `wg_p${at + 1}`));
    expect(ids.indexOf("wg_p37")).toBe(ids.indexOf("wg_p10") + 27);
    // Each patient has a screen of its own, after the screen that asks how many there are.
    const steps = (grown.design as unknown as typeof design).steps.filter((item) => item.label === "Patients · WG-SS").map((item) => item.groups);
    expect(steps).toEqual([["wg"], ...Array.from({ length: 37 }, (_, at) => [`wg_p${at + 1}`])]);
  });
});

describe("a signature question is signed on the phone whatever the form calls it", () => {
  const typeOf = (raw: Record<string, unknown>) => toMobileQuestion({ id: "s", label: "Sign", ...raw }, 0)?.type;
  it("reads the web builder's and an imported form's names for it", () => {
    expect(typeOf({ type: "signature" })).toBe("signature");
    expect(typeOf({ type: "draw" })).toBe("signature");
    expect(typeOf({ type: "image", appearance: "signature" })).toBe("signature");
    expect(typeOf({ type: "image", appearance: "Draw" })).toBe("signature");
    expect(typeOf({ type: "image" })).toBe("image");
    expect(typeOf({ type: "text", appearance: "signature" })).toBe("text");
  });
});
