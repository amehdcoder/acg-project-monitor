import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ post: vi.fn(), active: vi.fn(), offered: vi.fn(), facilities: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("@/lib/api-route", () => ({
  apiGet: (options: unknown) => options,
  apiPost: (options: unknown) => { mocks.post(options); return options; },
  apiHandlers: (...operations: unknown[]) => operations,
  apiError: (status: number, message: string) => Object.assign(new Error(message), { status }),
}));
vi.mock("@/lib/api-schemas/mobile-access.server", () => ({ requireActiveAccount: mocks.active }));
vi.mock("@/lib/api-schemas/mobile-special.server", () => ({
  offeredSpecialForms: mocks.offered, eyeFacilities: mocks.facilities, bloombergSchool: vi.fn(),
}));
import "@/routes/api/public/mobile/special/index";
import { specialId, specialPhotoPath } from "@/lib/api-schemas/mobile-special";

const userId = "11111111-1111-4111-8111-111111111111";
const entryId = "22222222-2222-4222-8222-222222222222";
const projectId = "33333333-3333-4333-8333-333333333333";
const reportId = "44444444-4444-4444-8444-444444444444";
const facility = { id: "55555555-5555-4555-8555-555555555555", name: "Dutse General Hospital", state: "Jigawa", lga: "Dutse" };
const input = {
  formId: specialId("eye_daily", projectId), entryId, completedAt: "2026-12-28T08:00:00.000Z",
  answers: {
    correction: "correct", wg_screen: "no", facility: facility.id, report_date: "2026-12-28",
    gps: { lat: 11.7, lng: 9.3, accuracy: 8 },
    consult_a40_f: 4, pwd_a40_f: 2, csom: "no",
    doc_1: specialPhotoPath("eye_daily", { userId, entryId, projectId }, reportId),
    doc_1_label: "Outpatient register", prepared_by: "Records officer", confirmed_by: "Dr Musa",
  },
};
type Handler = (context: { input: typeof input; userId: string; supabase: unknown }) => Promise<unknown>;
const handler = (mocks.post.mock.calls[0]?.[0] as { handler: Handler }).handler;
type Patient = { sex: string; age_band: string; has_disability: boolean };

function client(patients: Patient[], readError: unknown = null, countError: unknown = null) {
  const updates: Record<string, unknown>[] = [];
  const patientRead = vi.fn(async () => ({ data: patients, error: readError }));
  const update = vi.fn((values: Record<string, unknown>) => {
    updates.push(values);
    return { eq: () => ({
      select: async () => ({ data: [{ id: reportId }], error: null }),
      then: (resolve: (value: unknown) => unknown) => Promise.resolve({ error: countError }).then(resolve),
    }) };
  });
  const held = { eq: () => held, ilike: () => held, maybeSingle: async () => ({ data: { id: reportId, attachments: [] }, error: null }) };
  const supabase = { from: (table: string) => table === "eye_daily_patients"
    ? { select: () => ({ eq: patientRead }) }
    : { select: () => held, update } };
  return { supabase, updates, patientRead };
}

beforeEach(() => {
  mocks.active.mockResolvedValue(undefined);
  mocks.offered.mockResolvedValue([{ id: input.formId, code: "eye_daily", project: { id: projectId } }]);
  mocks.facilities.mockResolvedValue([facility]);
});

describe("Eye Health corrections without new WG-SS patients", () => {
  it("counts earlier screenings instead of overwriting them with typed figures", async () => {
    const db = client([{ sex: "f", age_band: "a40", has_disability: true }]);
    expect(await handler({ input, userId, supabase: db.supabase })).toEqual({ id: reportId, alreadySent: false });
    expect(db.patientRead).toHaveBeenCalledWith("report_id", reportId);
    expect(db.updates).toHaveLength(2);
    expect(db.updates[1]).toMatchObject({ summary: { pwd: { m: 0, f: 1 }, pwdAge: { a40: { m: 0, f: 1 } } } });
  });

  it("retains manual figures when the report has no screenings", async () => {
    const db = client([]);
    await handler({ input, userId, supabase: db.supabase });
    expect(db.patientRead).toHaveBeenCalledOnce();
    expect(db.updates).toHaveLength(1);
    expect(db.updates[0]).toMatchObject({ summary: { pwd: { m: 0, f: 2 } } });
  });

  it("does not report success when earlier screenings cannot be read", async () => {
    const error = { code: "08006" };
    const db = client([], error);
    await expect(handler({ input, userId, supabase: db.supabase })).rejects.toEqual(error);
    expect(db.updates).toHaveLength(1);
  });

  it("reports a recount save failure so the correction can be retried", async () => {
    const error = { code: "08006" };
    const db = client([{ sex: "f", age_band: "a40", has_disability: true }], null, error);
    await expect(handler({ input, userId, supabase: db.supabase })).rejects.toEqual(error);
    expect(db.updates).toHaveLength(2);
  });
});