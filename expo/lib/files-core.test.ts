import { describe, expect, it } from "bun:test";

import { accepted, chooserTypes, documentProblem, endingOf, fileProblem, kindOf, localFilesOf, offered, typeOf, type ConsentAnswers } from "./files-core";

const CONSENT_FORM = ["application/pdf", "image/*", ".doc", ".docx", ".odt"];
const limits = { maxFileBytes: 50 * 1024 * 1024, maxFiles: 12 };

describe("files a document type takes", () => {
  it("follows the web form's list for each document type", () => {
    expect(accepted(CONSENT_FORM, "application/pdf", "consent.pdf")).toBe(true);
    expect(accepted(CONSENT_FORM, "image/jpeg", "scan.jpg")).toBe(true);
    expect(accepted(CONSENT_FORM, "application/octet-stream", "consent.DOCX")).toBe(true);
    expect(accepted(CONSENT_FORM, "video/mp4", "clip.mp4")).toBe(false);
    expect(accepted(["video/*"], "video/quicktime", "clip.mov")).toBe(true);
    expect(accepted(["audio/*"], "image/png", "photo.png")).toBe(false);
    expect(accepted(undefined, "anything/at-all", "x")).toBe(true);
  });

  it("offers only the buttons that apply", () => {
    expect(offered(["image/*"])).toEqual({ photo: true, video: false, audio: false, file: false });
    expect(offered(["video/*"])).toEqual({ photo: false, video: true, audio: false, file: false });
    expect(offered(["audio/*"])).toEqual({ photo: false, video: false, audio: true, file: false });
    expect(offered(CONSENT_FORM)).toEqual({ photo: true, video: false, audio: false, file: true });
    expect(chooserTypes(CONSENT_FORM, "file")).toContain("application/pdf");
    expect(chooserTypes(CONSENT_FORM, "file")).not.toContain("image/*");
    expect(chooserTypes(["audio/*"], "audio")).toEqual(["audio/*"]);
  });

  it("reads a file's kind, ending and type", () => {
    expect(kindOf("audio/mpeg")).toBe("audio");
    expect(kindOf("application/pdf")).toBe("document");
    expect(endingOf("Consent Form.PDF", "application/pdf")).toBe("pdf");
    expect(endingOf("recording", "audio/mp4")).toBe("m4a");
    expect(typeOf("letter.docx", null)).toBe("application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  });

  it("says why a file cannot be attached", () => {
    const file = { name: "clip.mp4", mime: "video/mp4", size: 2_000_000 };
    expect(fileProblem(file, ["video/*"], limits, 0, "Beneficiary videos")).toBeNull();
    expect(fileProblem(file, ["image/*"], limits, 0, "Beneficiary photos")).toMatch(/not a kind of file/);
    expect(fileProblem({ ...file, size: 0 }, ["video/*"], limits, 0, "Beneficiary videos")).toMatch(/empty/);
    expect(fileProblem({ ...file, size: 60 * 1024 * 1024 }, ["video/*"], limits, 0, "Beneficiary videos")).toMatch(/largest file/);
    expect(fileProblem(file, ["video/*"], limits, 12, "Beneficiary videos")).toMatch(/No more than 12/);
  });

  it("finds the files an entry carries", () => {
    expect(localFilesOf({ files: [{ id: "a", name: "a.pdf", mime: "application/pdf", size: 3 }, { nope: true }] })).toHaveLength(1);
    expect(localFilesOf({ id: "x" })).toEqual([]);
    expect(localFilesOf(null)).toEqual([]);
  });
});

describe("what a Documents record needs before it is saved", () => {
  const setup = {
    attestations: [{ id: "purpose" }, { id: "voluntary" }],
    modes: [{ value: "signature", witness: false }, { value: "verbal", witness: true }],
  };
  const consent: ConsentAnswers = { givenBy: "beneficiary", givenByName: "", relationship: "", language: "", mode: "signature", witnessName: "", confirmed: ["purpose", "voluntary"], officerName: "Halima Sani", officerDesignation: "", signature: "data:image/svg+xml;base64,AAAA" };
  const good = { serviceName: "Consent form", date: "2026-12-29", files: 1, consent };

  it("accepts a complete record", () => expect(documentProblem(good, setup, "2026-12-29")).toBeNull());
  it("needs a file, every statement, the officer's name and a signature", () => {
    expect(documentProblem({ ...good, files: 0 }, setup, "2026-12-29")).toMatch(/Attach/);
    expect(documentProblem({ ...good, consent: { ...consent, confirmed: ["purpose"] } }, setup, "2026-12-29")).toMatch(/every consent statement/);
    expect(documentProblem({ ...good, consent: { ...consent, officerName: " " } }, setup, "2026-12-29")).toMatch(/record officer/);
    expect(documentProblem({ ...good, consent: { ...consent, signature: null } }, setup, "2026-12-29")).toMatch(/sign/);
  });
  it("needs a witness for any consent that is not a written signature", () => {
    expect(documentProblem({ ...good, consent: { ...consent, mode: "verbal" } }, setup, "2026-12-29")).toMatch(/witness/);
    expect(documentProblem({ ...good, consent: { ...consent, mode: "verbal", witnessName: "Bala Umar" } }, setup, "2026-12-29")).toBeNull();
  });
  it("refuses a date obtained in the future", () => expect(documentProblem({ ...good, date: "2026-12-30" }, setup, "2026-12-29")).toMatch(/future/));
});
