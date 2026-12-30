import { describe, expect, it } from "vitest";

import { countKoboQuestions, koboFeedId, koboFormId, koboFormRefusal, koboRecord, toKoboLists, toKoboRows } from "@/lib/api-schemas/mobile-kobo";

// A form as KoboToolbox describes it: a field-list group, a repeat with a counted repeat inside, a picture.
const content = {
  translations: ["Hausa (ha)", "English (en)"],
  settings: { default_language: "English (en)" },
  survey: [
    { type: "start", name: "start" },
    { type: "username", name: "username" },
    { type: "begin_group", name: "place", label: ["Wuri", "Place"], appearance: "field-list" },
    { type: "select_one", select_from_list_name: "States", name: "State", label: ["Jiha", "State"], required: true, appearance: "minimal autocomplete" },
    { type: "select_one LGAs", name: "LGA", label: ["LGA", "LGA"], required: "yes", choice_filter: "State=${State}" },
    { type: "geopoint", name: "GPS", label: ["GPS", "GPS"], required: "true" },
    { type: "end_group" },
    { type: "image", $autoname: "photo", label: ["Hoto", "Photo"], required: false, relevant: "${State} = 'Kano'" },
    { type: "begin repeat", name: "Visits", label: [null, "Visit"] },
    { type: "text", name: "who", label: [null, "Who"], required: "minimal" },
    { type: "begin_repeat", name: "children", repeat_count: "${n}" },
    { type: "select_multiple signs", name: "seen", label: [null, "Seen"] },
    { type: "end_repeat" },
    { type: "end repeat" },
  ],
  choices: [
    { list_name: "States", name: "Kano", label: ["Kano", "Kano"], $kuid: "x" },
    { list_name: "LGAs", $autovalue: "Dala", label: [null, "Dala"], State: "Kano", "media::image": "a.png" },
  ],
};
const { rows, unsupported } = toKoboRows(content);

describe("a connected Kobo form as the phone receives it", () => {
  it("is known by the id of its connection", () => {
    const id = koboFormId("0FA75A0F-1BCF-443A-9F10-05E42F6D6FFE");
    expect(id).toBe("kobo-0fa75a0f-1bcf-443a-9f10-05e42f6d6ffe");
    expect(koboFeedId(id)).toBe("0fa75a0f-1bcf-443a-9f10-05e42f6d6ffe");
    expect(koboFeedId("special-bmz-0fa75a0f-1bcf-443a-9f10-05e42f6d6ffe")).toBeNull();
    expect(koboFeedId("kobo-not-an-id")).toBeNull();
  });

  it("reads rows in the form's default language, with their rules as written", () => {
    expect(unsupported).toEqual([]);
    expect(rows.map((row) => `${row.kind}:${row.type}:${row.name ?? ""}`)).toEqual([
      "meta:start:start", "meta:username:username", "group:begin_group:place", "question:select_one:State", "question:select_one:LGA", "question:geopoint:GPS", "end:end_group:",
      "question:image:photo", "repeat:begin_repeat:Visits", "question:text:who", "repeat:begin_repeat:children", "question:select_multiple:seen", "end:end_repeat:", "end:end_repeat:",
    ]);
    const lga = rows.find((row) => row.name === "LGA");
    expect(lga).toMatchObject({ label: "LGA", list: "LGAs", required: "true()", choiceFilter: "State=${State}" });
    expect(rows.find((row) => row.name === "State")).toMatchObject({ label: "State", appearance: "minimal autocomplete", list: "States" });
    // "Always" and "never" are plain; anything else written in the required column is passed on as the form's rule.
    expect(rows.find((row) => row.name === "photo")?.required).toBeNull();
    expect(rows.find((row) => row.name === "who")?.required).toBe("minimal");
    expect(countKoboQuestions(rows)).toBe(6);
  });

  it("keeps the columns a choice filter reads, and nothing Kobo adds for itself", () => {
    expect(toKoboLists(content)).toEqual({ States: [{ name: "Kano", label: "Kano", filter: null }], LGAs: [{ name: "Dala", label: "Dala", filter: { State: "Kano" } }] });
  });

  it("names the question types the app cannot draw", () => {
    expect(toKoboRows({ survey: [{ type: "barcode", name: "code" }, { type: "audio", name: "voice" }, { type: "text", name: "ok" }] }).unsupported).toEqual(["audio", "barcode"]);
  });
});

describe("the record KoboToolbox is given", () => {
  const send = (values: { path: string; value: string }[]) => koboRecord({ formUid: "aForm123", rows, values, instanceId: "uuid:11111111-2222-4333-8444-555555555555", instanceName: "Gari-Kano" });

  it("nests answers under their groups and repeats, in the form's order", () => {
    const record = send([
      { path: "Visits[2]/who", value: "Hauwa" },
      { path: "Visits[1]/children[2]/seen", value: "a b" },
      { path: "Visits[1]/who", value: "Musa & <Sons>" },
      { path: "place/GPS", value: "12 8.5 0 5" },
      { path: "place/State", value: "Kano" },
      { path: "start", value: "2026-12-30T08:00:00.000Z" },
    ]);
    expect(record).toEqual({
      files: [],
      xml:
        '<?xml version="1.0" encoding="UTF-8"?><aForm123 id="aForm123"><start>2026-12-30T08:00:00.000Z</start><place><State>Kano</State><GPS>12 8.5 0 5</GPS></place>' +
        "<Visits><who>Musa &amp; &lt;Sons&gt;</who><children></children><children><seen>a b</seen></children></Visits><Visits><who>Hauwa</who></Visits>" +
        "<meta><instanceID>uuid:11111111-2222-4333-8444-555555555555</instanceID><instanceName>Gari-Kano</instanceName></meta></aForm123>",
    });
  });

  it("names a picture by the file sent with it", () => {
    const record = send([{ path: "photo", value: "picture:aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee" }, { path: "place/State", value: "Kano" }]);
    expect("files" in record && record.files).toEqual([{ photoId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", name: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.jpg" }]);
    expect("xml" in record && record.xml).toContain("<photo>aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.jpg</photo>");
    // Words in place of a picture are never passed on as one.
    const typed = send([{ path: "photo", value: "../../secret.jpg" }, { path: "place/State", value: "Kano" }]);
    expect("xml" in typed && typed.xml).not.toContain("photo");
  });

  it("refuses an answer that sits nowhere in the form, rather than dropping it", () => {
    expect(send([{ path: "place/State", value: "Kano" }, { path: "place/Village", value: "x" }])).toEqual({ problem: expect.stringMatching(/does not match the form/) });
    expect(send([{ path: "State", value: "Kano" }])).toEqual({ problem: expect.stringMatching(/does not match the form/) });
    expect(send([{ path: "place/State", value: "Kano" }, { path: "place/State", value: "Jigawa" }])).toEqual({ problem: "An answer was sent twice." });
    expect(send([{ path: "Visits[9000]/who", value: "x" }])).toEqual({ problem: expect.stringMatching(/more repeated sections/) });
    expect(send([])).toEqual({ problem: "This entry holds no answers." });
    expect(koboRecord({ formUid: "not a form", rows, values: [{ path: "place/State", value: "Kano" }], instanceId: "uuid:x", instanceName: null })).toEqual({ problem: expect.any(String) });
  });

  it("says in plain words why Kobo did not take an entry", () => {
    expect(koboFormRefusal(402, null)).toMatch(/submission limit/);
    expect(koboFormRefusal(403, null)).toMatch(/connect it again/);
    expect(koboFormRefusal(400, true)).toMatch(/archived/);
    expect(koboFormRefusal(404, false)).toMatch(/could not find/);
    expect(koboFormRefusal(500, false)).toBeNull();
  });
});
