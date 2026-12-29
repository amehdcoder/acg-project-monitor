import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ post: vi.fn(), context: vi.fn(), edge: vi.fn(), from: vi.fn(), upload: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("@/lib/api-route", () => ({
  apiPost: (options: unknown) => { mocks.post(options); return options; },
  apiHandlers: (...operations: unknown[]) => operations,
  apiError: (status: number, message: string) => Object.assign(new Error(message), { status }),
}));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: mocks.from, storage: { from: () => ({ upload: mocks.upload }) } } }));
vi.mock("@/lib/api-schemas/mobile-device.server", async (original) => ({ ...(await original<typeof import("@/lib/api-schemas/mobile-device.server")>()), deviceContext: mocks.context, edge: mocks.edge }));

import { ACCESS_ENDED, collectProblem, DeviceWorkspace, joinProblem } from "@/lib/api-schemas/mobile-device";
import { toWorkspace } from "@/lib/api-schemas/mobile-device.server";
import "@/routes/api/public/mobile/device/entries";

const project = "11111111-1111-4111-8111-111111111111";
const formId = "22222222-2222-4222-8222-222222222222";
const entryId = "33333333-3333-4333-8333-333333333333";
const pictureId = "44444444-4444-4444-8444-444444444444";
const token = "t".repeat(64);
const questions = [{ id: "q1", type: "text", label: "Name of community", required: true }];
const form = { id: formId, name: "Household visit", description: null, project_id: project, questions, settings: {}, status: "active", updated_at: "2026-12-01T00:00:00Z" };

describe("what a joined phone is given", () => {
  const reply = (extra: Record<string, unknown> = {}, access: Record<string, unknown> = {}) => ({
    access: { allowForms: true, allowCases: false, allowSeeclear: false, allowMicroplanning: false, ...access },
    bundle: { project: { id: project, name: "Kano MDA" }, forms: [form], caseTypes: [], microplanning: null, eyeReporting: null, ...extra },
  });

  it("keeps the project's fillable forms whole, in the shape the phone stores", () => {
    const workspace = toWorkspace(reply(), "Aisha — Kaugama 3");
    expect(DeviceWorkspace.safeParse(workspace).success).toBe(true);
    expect(workspace).toMatchObject({ project: { id: project, name: "Kano MDA" }, label: "Aisha — Kaugama 3", microplan: null, access: { forms: true, seeclear: false, microplanning: false, eyeReporting: false } });
    expect(workspace?.forms.map((item) => item.id)).toEqual([formId]);
    expect(workspace?.forms[0]?.groups[0]?.questions[0]).toMatchObject({ id: "q1", required: true });
  });

  it("leaves out dashboards, forms with no questions and forms a joined device cannot save", () => {
    const workspace = toWorkspace(
      reply({
        forms: [
          form,
          { ...form, id: "55555555-5555-4555-8555-555555555555", name: "Empty", questions: [] },
          { ...form, id: "66666666-6666-4666-8666-666666666666", name: "Bloomberg", settings: { bloomberg_kind: "form" } },
          { ...form, id: "77777777-7777-4777-8777-777777777777", name: "SAIRF", settings: { irf_kind: "form" } },
        ],
      }),
      "Aisha",
    );
    expect(workspace?.forms.map((item) => item.id)).toEqual([formId]);
  });

  it("adds See Clear, the Eye Health reports and Geo Microplanning only where the project allows them", () => {
    const workspace = toWorkspace(
      reply({ eyeReporting: { facilities: [{ id: "88888888-8888-4888-8888-888888888888", name: "Dutse General Hospital", state: "Jigawa", lga: "Dutse" }] }, microplanning: { scope: { states: ["Kano"], lgas: [], wards: [] } } }, { allowSeeclear: true, allowMicroplanning: true }),
      "Aisha",
    );
    expect(DeviceWorkspace.safeParse(workspace).success).toBe(true);
    expect(workspace?.forms.map((item) => item.id).sort()).toEqual([formId, `special-eye_daily-${project}`, `special-eye_wg-${project}`, `special-seeclear-${project}`].sort());
    expect(Object.keys(workspace?.microplan?.places ?? {})).toEqual(["Kano"]);
    expect(workspace?.access).toMatchObject({ seeclear: true, microplanning: true, eyeReporting: true });
  });

  it("is nothing without a project", () => {
    expect(toWorkspace({ access: {}, bundle: { project: null, forms: [] } }, "Aisha")).toBeNull();
  });

  it("does not offer shared or unscoped forms that project-collect cannot accept", () => {
    const workspace = toWorkspace(reply({ forms: [
      form,
      { ...form, id: "shared-form", project_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
      { ...form, id: "unscoped-form", project_id: null },
      { ...form, id: "missing-project-form", project_id: undefined },
    ] }), "Aisha");
    expect(workspace?.forms.map((item) => item.id)).toEqual([formId]);
    expect(workspace?.forms.every((item) => item.projectId === project)).toBe(true);
  });

  it("says what went wrong in the web's own words", () => {
    expect(joinProblem("invalid_code")).toBe("That project code was not recognised.");
    expect(joinProblem("invalid_pin")).toBe("That PIN is not correct for this project.");
    expect(joinProblem("code_expired")).toContain("expired");
    expect(joinProblem("something_else")).toBe("Could not join this project. Please try again.");
    expect(collectProblem("geography_outside_project")).toContain("outside");
    expect(collectProblem("unknown")).toBe("The server did not accept this entry.");
  });
});

type Send = (context: { input: Record<string, unknown> }) => Promise<unknown>;
const send = (input: Record<string, unknown>) => (mocks.post.mock.calls[0]?.[0] as { handler: Send }).handler({ input: { token, entryId, completedAt: "2026-12-29T09:00:00.000Z", ...input } });
const device = { deviceId: "phone-1", projectId: project, label: "Aisha — Kaugama 3", allowForms: true, allowSeeclear: false, allowMicroplanning: false, collectorUserId: "99999999-9999-4999-8999-999999999999" };

/** A stand-in for one table: every filter returns the same reply. */
const table = (data: unknown) => {
  const chain: Record<string, unknown> = {};
  for (const name of ["select", "eq", "in", "lt", "delete"]) chain[name] = () => chain;
  chain["maybeSingle"] = () => Promise.resolve({ data, error: null });
  chain["then"] = (done: (value: { data: unknown; error: null }) => unknown) => Promise.resolve({ data, error: null }).then(done);
  return chain;
};

describe("sending from a joined phone", () => {
  beforeEach(() => {
    mocks.context.mockReset().mockResolvedValue(device);
    mocks.edge.mockReset().mockResolvedValue({ status: 200, body: { accepted: [entryId], rejected: [] } });
    mocks.upload.mockReset().mockResolvedValue({ error: null });
    mocks.from.mockReset().mockImplementation((name: string) => table(name === "forms" ? form : name === "mobile_form_pictures" ? [{ id: pictureId, image: "/9j/AAAA" }] : []));
  });

  it("saves a form through the web's collection function, under this phone's name and with its picture in place", async () => {
    expect(await send({ kind: "form", formId, answers: { q1: "Kaugama", photo: `picture:${pictureId}` }, location: { lat: 12.1, lng: 9.3, accuracy: 6 } })).toEqual({ id: entryId, alreadySent: false });
    const [name, body, bearer] = mocks.edge.mock.calls[0] as [string, { records: { id: string; formId: string; submissionUuid: string; location: unknown; data: Record<string, unknown> }[] }, string];
    expect(name).toBe("project-collect");
    expect(bearer).toBe(token);
    expect(body.records).toHaveLength(1);
    expect(body.records[0]).toMatchObject({ id: entryId, submissionUuid: entryId, formId, location: { lat: 12.1, lng: 9.3 } });
    expect(body.records[0]?.data).toMatchObject({ q1: "Kaugama", photo: "data:image/jpeg;base64,/9j/AAAA", form_metadata: { respondent_name: "Aisha — Kaugama 3", project_id: project, source: "mobile_app_device" } });
  });

  it("refuses with the reason when the project's access has ended", async () => {
    mocks.edge.mockResolvedValue({ status: 401, body: { error: "device_not_authorized" } });
    await expect(send({ kind: "form", formId, answers: { q1: "Kaugama" } })).rejects.toMatchObject({ status: 403, message: ACCESS_ENDED });
  });

  it("refuses an entry the server rejects, and keeps one the server failed to write for another try", async () => {
    mocks.edge.mockResolvedValue({ status: 200, body: { accepted: [], rejected: [{ id: entryId, reason: "form_not_in_project" }] } });
    await expect(send({ kind: "form", formId, answers: { q1: "Kaugama" } })).rejects.toMatchObject({ status: 400, message: collectProblem("form_not_in_project") });
    mocks.edge.mockResolvedValue({ status: 200, body: { accepted: [], rejected: [{ id: entryId, reason: "write_failed" }] } });
    await expect(send({ kind: "form", formId, answers: { q1: "Kaugama" } })).rejects.toMatchObject({ status: 502 });
    mocks.edge.mockResolvedValue({ status: 500, body: {} });
    await expect(send({ kind: "form", formId, answers: { q1: "Kaugama" } })).rejects.toMatchObject({ status: 502 });
  });

  it("does not send a form the project switched off for joined phones, or one that needs a location without it", async () => {
    mocks.context.mockResolvedValue({ ...device, allowForms: false });
    await expect(send({ kind: "form", formId, answers: {} })).rejects.toMatchObject({ status: 403 });
    mocks.context.mockResolvedValue(device);
    mocks.from.mockImplementation(() => table({ ...form, settings: { requireLocation: true } }));
    await expect(send({ kind: "form", formId, answers: { q1: "x" } })).rejects.toMatchObject({ status: 400 });
    expect(mocks.edge).not.toHaveBeenCalled();
  });

  it("asks for the picture again when it did not arrive", async () => {
    mocks.from.mockImplementation((name: string) => table(name === "forms" ? form : []));
    await expect(send({ kind: "form", formId, answers: { photo: `picture:${pictureId}` } })).rejects.toMatchObject({ status: 400 });
    expect(mocks.edge).not.toHaveBeenCalled();
  });

  it("does not take microplanning, See Clear or another project's form unless the project allows it", async () => {
    await expect(send({ kind: "microplan", formId: "microplan", answers: {} })).rejects.toMatchObject({ status: 403 });
    await expect(send({ kind: "special", formId: `special-seeclear-${project}`, answers: {} })).rejects.toMatchObject({ status: 403 });
    await expect(send({ kind: "special", formId: "special-seeclear-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", answers: {} })).rejects.toMatchObject({ status: 404 });
    await expect(send({ kind: "special", formId: `special-bloomberg-${project}`, answers: {} })).rejects.toMatchObject({ status: 403 });
    expect(mocks.edge).not.toHaveBeenCalled();
  });

  it("needs the project's collection account", async () => {
    mocks.context.mockResolvedValue({ ...device, collectorUserId: null });
    await expect(send({ kind: "form", formId, answers: {} })).rejects.toMatchObject({ status: 409 });
  });
});
