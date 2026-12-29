import { beforeEach, describe, expect, it, vi } from "vitest";

import { consentProblem, documentAccepted, documentBelongsTo, documentData, documentPath, documentsSetup } from "@/lib/api-schemas/mobile-documents";
import { resolveAccess } from "@/lib/api-schemas/mobile-records";
import { DOCUMENT_ATTESTATIONS } from "@/lib/programmeModule/documentsDefinition";

const mocks = vi.hoisted(() => ({ posts: [] as { name: string; handler: (context: unknown) => Promise<unknown> }[], active: vi.fn(), access: vi.fn(), setup: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("@/lib/api-route", () => ({
  apiGet: (options: unknown) => options,
  apiPost: (options: { name: string; handler: (context: unknown) => Promise<unknown> }) => { mocks.posts.push(options); return options; },
  apiHandlers: (...operations: unknown[]) => operations,
  apiError: (status: number, message: string) => Object.assign(new Error(message), { status }),
}));
vi.mock("@/lib/api-schemas/mobile-access.server", () => ({ requireActiveAccount: mocks.active }));
vi.mock("@/lib/api-schemas/mobile-records.server", () => ({ loadRecordsAccess: mocks.access, loadRecordsSetup: mocks.setup }));
import "@/routes/api/public/mobile/documents/index";
import "@/routes/api/public/mobile/cdds";

const PROJECT = "11111111-1111-4111-8111-111111111111";
const PERSON = "22222222-2222-4222-8222-222222222222";
const FILE = "33333333-3333-4333-8333-333333333333";
const OTHER = "44444444-4444-4444-8444-444444444444";
const consent = {
  givenBy: "beneficiary", mode: "signature", confirmed: DOCUMENT_ATTESTATIONS.map((item) => item.id),
  officerName: "Halima Sani", signature: "data:image/svg+xml;base64,AAAA", signedAt: "2026-12-29T09:00:00+01:00",
};
const operation = (name: string) => mocks.posts.find((item) => item.name === name)!;

describe("documents on the phone", () => {
  it("takes the kinds of file the web form lists for each document type", () => {
    expect(documentAccepted("Consent form", "application/pdf", "consent.pdf")).toBe(true);
    expect(documentAccepted("Consent form", "application/octet-stream", "consent.docx")).toBe(true);
    expect(documentAccepted("Consent form", "video/mp4", "clip.mp4")).toBe(false);
    expect(documentAccepted("Beneficiary videos", "video/mp4", "clip.mp4")).toBe(true);
    expect(documentAccepted("Beneficiary photos", "audio/mpeg", "voice.mp3")).toBe(false);
    expect(documentAccepted("Beneficiary audio clips", "audio/mpeg", "voice.mp3")).toBe(true);
  });

  it("keeps a file in the web's folder and only accepts one kept for that very person", () => {
    const path = documentPath(PROJECT, PERSON, FILE, "pdf");
    expect(path).toBe(`${PROJECT}/${PERSON}/${FILE}.pdf`);
    expect(documentBelongsTo(path, PROJECT, PERSON)).toBe(true);
    expect(documentBelongsTo(path, PROJECT, OTHER)).toBe(false);
    expect(documentBelongsTo(`${PROJECT}/${PERSON}/../${OTHER}/${FILE}.pdf`, PROJECT, PERSON)).toBe(false);
    expect(documentBelongsTo(`${PROJECT}/eye-reports/${FILE}.pdf`, PROJECT, PERSON)).toBe(false);
  });

  it("needs every statement confirmed, the officer's name, a signature, and a witness unless signed in writing", () => {
    expect(consentProblem(consent)).toBeNull();
    expect(consentProblem({ ...consent, confirmed: consent.confirmed.slice(1) })).toMatch(/statement/);
    expect(consentProblem({ ...consent, officerName: " " })).toMatch(/officer/);
    expect(consentProblem({ ...consent, signature: "not a picture of a signature" })).toMatch(/sign/);
    expect(consentProblem({ ...consent, mode: "thumbprint" })).toMatch(/witness/);
    expect(consentProblem({ ...consent, mode: "verbal", witnessName: "Bala Umar" })).toBeNull();
  });

  it("saves what the web form saves: the files, the signed consent, no result or outcome", () => {
    const data = documentData([{ path: `${PROJECT}/${PERSON}/${FILE}.pdf`, name: "consent.pdf", mime: "application/pdf", size: 1200, capturedAt: "2026-12-29T09:00:00+01:00" }], { ...consent, givenByName: "Amina Bello", relationship: "ignored for the person themself" }, " Seen at home ", "officer") as {
      attachment_count: number; attachments: Record<string, unknown>[]; notes: string; informed_consent: Record<string, unknown>;
    };
    expect(data.attachment_count).toBe(1);
    expect(data.attachments[0]).toEqual({ ref: `${PROJECT}/${PERSON}/${FILE}.pdf`, name: "consent.pdf", mime: "application/pdf", size: 1200, kind: "document", captured_at: "2026-12-29T09:00:00+01:00" });
    expect(data.notes).toBe("Seen at home");
    expect(data.informed_consent).toMatchObject({ given_by: "beneficiary", given_by_name: "Amina Bello", relationship: null, witness_name: null, officer_name: "Halima Sani", signed_by: "officer" });
    expect((data.informed_consent["attestations"] as unknown[]).length).toBe(DOCUMENT_ATTESTATIONS.length);
  });

  it("offers the project's document types, falling back to the standard four", () => {
    expect(documentsSetup({ key: "documents", services: [] }).services).toEqual(["Consent form", "Beneficiary photos", "Beneficiary videos", "Beneficiary audio clips"]);
    expect(documentsSetup({ key: "documents", services: [] }).accept["Beneficiary videos"]).toEqual(["video/*"]);
    expect(documentsSetup({ key: "documents", services: [] }).modes.filter((mode) => mode.witness).map((mode) => mode.value)).toEqual(["thumbprint", "verbal"]);
  });
});

describe("saving a document", () => {
  const input = {
    id: FILE, beneficiaryId: PERSON, componentKey: "documents", serviceName: "Consent form", serviceDate: "2026-12-29",
    attachments: [{ path: `${PROJECT}/${PERSON}/${FILE}.pdf`, name: "consent.pdf", mime: "application/pdf", size: 1200, capturedAt: "2026-12-29T09:00:00+01:00" }],
    consent, notes: null,
  };
  function client({ existing = false, stored = true } = {}) {
    const inserts: { table: string; row: Record<string, unknown> }[] = [];
    const from = vi.fn((table: string) => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: table === "beneficiaries" ? { id: PERSON, project_id: PROJECT, module_id: "module" } : existing ? { id: FILE } : null, error: null }) }) }),
      insert: async (row: Record<string, unknown>) => { inserts.push({ table, row }); return { error: null }; },
    }));
    const storage = { from: () => ({ list: async () => ({ data: stored ? [{ name: `${FILE}.pdf` }] : [], error: null }) }) };
    return { from, storage, inserts };
  }
  beforeEach(() => {
    mocks.active.mockResolvedValue(undefined);
    mocks.setup.mockResolvedValue({ components: [{ key: "documents", label: "Documents", services: [] }, { key: "mmdp", label: "MMDP", services: ["Limb care"] }] });
    mocks.access.mockResolvedValue({ access: { recordService: true }, components: null });
  });

  it("saves the service row and notes it in the record's history", async () => {
    const supabase = client();
    await expect(operation("recordDocument").handler({ input, supabase, userId: "officer" })).resolves.toMatchObject({ id: FILE, serviceName: "Consent form", result: null });
    expect(supabase.inserts.map((item) => item.table)).toEqual(["beneficiary_services", "beneficiary_audit"]);
    expect(supabase.inserts[0]?.row).toMatchObject({ id: FILE, submission_uuid: FILE, beneficiary_id: PERSON, project_id: PROJECT, component_key: "documents", status: "on_track", result: null, recorded_by: "officer" });
    expect(supabase.inserts[1]?.row).toMatchObject({ action: "document_recorded", new_value: "Consent form", actor_id: "officer" });
  });

  it("answers a repeat of the same document without saving it twice", async () => {
    const supabase = client({ existing: true });
    await expect(operation("recordDocument").handler({ input, supabase, userId: "officer" })).resolves.toMatchObject({ id: FILE });
    expect(supabase.inserts).toEqual([]);
  });

  it("refuses a file that is not stored, another person's file, the wrong kind of file and an area that is not Documents", async () => {
    await expect(operation("recordDocument").handler({ input, supabase: client({ stored: false }), userId: "officer" })).rejects.toThrow(/not been stored/);
    const theirs = { ...input, attachments: [{ ...input.attachments[0]!, path: `${PROJECT}/${OTHER}/${FILE}.pdf` }] };
    await expect(operation("recordDocument").handler({ input: theirs, supabase: client(), userId: "officer" })).rejects.toThrow(/does not belong/);
    const video = { ...input, attachments: [{ ...input.attachments[0]!, name: "clip.mp4", mime: "video/mp4" }] };
    await expect(operation("recordDocument").handler({ input: video, supabase: client(), userId: "officer" })).rejects.toThrow(/not a kind of file/);
    await expect(operation("recordDocument").handler({ input: { ...input, componentKey: "mmdp" }, supabase: client(), userId: "officer" })).rejects.toThrow(/Documents is not available/);
  });

  it("refuses an account that may not record services, or not for that programme area", async () => {
    mocks.access.mockResolvedValue({ access: { recordService: false }, components: null });
    await expect(operation("recordDocument").handler({ input, supabase: client(), userId: "officer" })).rejects.toMatchObject({ status: 403 });
    mocks.access.mockResolvedValue({ access: { recordService: true }, components: ["mmdp"] });
    await expect(operation("recordDocument").handler({ input, supabase: client(), userId: "officer" })).rejects.toMatchObject({ status: 403 });
  });
});

describe("registering a CDD from the phone", () => {
  const input = { id: FILE, projectId: PROJECT, facilityId: "facility", fullName: "Musa Ibrahim", trainingStatus: "trained", isActive: true, sex: "Male", trainedOn: null };
  function client(insertError: unknown = null) {
    const rows: Record<string, unknown>[] = [];
    const chain: Record<string, unknown> = {};
    for (const step of ["select", "eq", "order", "limit"]) chain[step] = () => chain;
    chain["maybeSingle"] = async () => ({ data: { id: "module" }, error: null });
    chain["insert"] = async (row: Record<string, unknown>) => { rows.push(row); return { error: insertError }; };
    return { from: () => chain, rows };
  }
  beforeEach(() => {
    mocks.active.mockResolvedValue(undefined);
    mocks.access.mockResolvedValue({ access: { registerCdd: true }, facilities: [{ id: "facility", name: "Gwammaja PHC", state: "Kano", lga: "Dala", ward: "Gwammaja" }] });
  });

  it("saves the row the web form saves, under the phone's id", async () => {
    const supabase = client();
    await expect(operation("registerCdd").handler({ input, supabase, userId: "caller" })).resolves.toEqual({ id: FILE, fullName: "Musa Ibrahim", facilityName: "Gwammaja PHC" });
    expect(supabase.rows[0]).toMatchObject({ id: FILE, project_id: PROJECT, module_id: "module", facility_id: "facility", full_name: "Musa Ibrahim", sex: "Male", training_status: "trained", trained_on: null, is_active: true });
  });

  it("treats the same CDD arriving twice as saved", async () => {
    await expect(operation("registerCdd").handler({ input, supabase: client({ code: "23505" }), userId: "caller" })).resolves.toMatchObject({ id: FILE });
  });

  it("refuses an account that may not register CDDs, a facility out of reach and a status the form does not offer", async () => {
    await expect(operation("registerCdd").handler({ input: { ...input, facilityId: "elsewhere" }, supabase: client(), userId: "caller" })).rejects.toMatchObject({ status: 403 });
    await expect(operation("registerCdd").handler({ input: { ...input, trainingStatus: "expert" }, supabase: client(), userId: "caller" })).rejects.toMatchObject({ status: 400 });
    mocks.access.mockResolvedValue({ access: { registerCdd: false }, facilities: [] });
    await expect(operation("registerCdd").handler({ input, supabase: client(), userId: "caller" })).rejects.toMatchObject({ status: 403 });
  });

  it("offers registration to whoever manages CDDs and may record at a facility, as the web does", () => {
    expect(resolveAccess({ admin: true, permissions: null, facilityCount: 2 }).registerCdd).toBe(true);
    expect(resolveAccess({ admin: false, permissions: { manage_cdds: true }, facilityCount: 1 }).registerCdd).toBe(true);
    expect(resolveAccess({ admin: false, permissions: { view_records: true }, facilityCount: 1 }).registerCdd).toBe(false);
    expect(resolveAccess({ admin: false, permissions: { manage_cdds: true }, facilityCount: 0 }).registerCdd).toBe(false);
    expect(resolveAccess({ admin: false, permissions: { manage_cdds: true, hidden_views: ["casesearch"] }, facilityCount: 1 }).registerCdd).toBe(false);
  });
});
